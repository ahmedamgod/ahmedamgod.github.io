#!/usr/bin/env bash
# Concurrency checks against the database prepared by run_local.sh:
#  1) 10 parallel identical order submissions (same idempotency key) -> 1 order
#  2) 2 employees claiming the same escalated order at the same moment -> 1 holder
set -eo pipefail
DB=${TEST_DB:-souq_test}
P="psql -X -q -t -A -U ${PGUSER:-postgres} -d $DB"
CUST=aaaaaaaa-0000-0000-0000-000000000003
SHOP=$($P -c "select id from shops limit 1")
OIL=$($P -c "select id from products where name like 'زيت%' limit 1")
REQ=$($P -c "select gen_random_uuid()")
$P -c "update profiles set is_suspended=false"
before=$($P -c "select count(*) from orders")
for i in $(seq 1 10); do
  $P -c "set role authenticated; select set_config('request.jwt.claims','{\"sub\":\"$CUST\",\"role\":\"authenticated\"}',false);
         select public.place_order('$SHOP','[{\"product_id\":\"$OIL\",\"quantity\":1}]','pickup','$REQ');" >/dev/null &
done
wait
after=$($P -c "select count(*) from orders")
[ $((after - before)) -eq 1 ] && echo "ok - 10 parallel duplicate submissions created exactly 1 order" || { echo "FAIL duplicates: $((after-before))"; exit 1; }

OID=$($P -c "select id from orders where client_request_id='$REQ'")
$P -c "update orders set created_at = now() - interval '65 seconds' where id='$OID'; select public.process_order_timers();" >/dev/null
ok=0; fail=0
for U in aaaaaaaa-0000-0000-0000-000000000005 aaaaaaaa-0000-0000-0000-000000000006; do
  ( $P -c "set role authenticated; select set_config('request.jwt.claims','{\"sub\":\"$U\",\"role\":\"authenticated\"}',false);
           select public.support_claim_order('$OID');" >/dev/null 2>&1 && echo OK || echo LOCKED ) > /tmp/claim_$U &
done
wait
res=$(cat /tmp/claim_aaaaaaaa-0000-0000-0000-00000000000[56] | sort | tr '\n' ' ')
[ "$res" = "LOCKED OK " ] && echo "ok - simultaneous claims: exactly one employee got the lock" || { echo "FAIL claim race: $res"; exit 1; }
open=$($P -c "select count(*) from employee_assignments where order_id='$OID' and released_at is null")
[ "$open" = "1" ] && echo "ok - one open assignment" || { echo "FAIL assignments: $open"; exit 1; }
echo "CONCURRENCY TESTS PASSED"
