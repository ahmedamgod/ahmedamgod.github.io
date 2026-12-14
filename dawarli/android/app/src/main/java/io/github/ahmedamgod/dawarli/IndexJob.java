package io.github.ahmedamgod.dawarli;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.provider.MediaStore;

/** New photos get looked at in the background: when the gallery changes, and every few hours. */
public class IndexJob extends JobService {

    private static final int NEW_MEDIA = 1, PERIODIC = 2;
    private volatile boolean mine;

    static void schedule(Context c) { schedule(c, false); }

    private static void schedule(Context c, boolean again) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (js == null) return;
        ComponentName cn = new ComponentName(c, IndexJob.class);
        try {
            if (again || js.getPendingJob(NEW_MEDIA) == null)
            js.schedule(new JobInfo.Builder(NEW_MEDIA, cn)
                    .addTriggerContentUri(new JobInfo.TriggerContentUri(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, JobInfo.TriggerContentUri.FLAG_NOTIFY_FOR_DESCENDANTS))
                    .addTriggerContentUri(new JobInfo.TriggerContentUri(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, JobInfo.TriggerContentUri.FLAG_NOTIFY_FOR_DESCENDANTS))
                    .setTriggerContentUpdateDelay(20_000).setTriggerContentMaxDelay(10 * 60_000)
                    .setRequiresBatteryNotLow(true)
                    .build());
        } catch (Throwable ignored) { }
        try {
            if (js.getPendingJob(PERIODIC) == null)
                js.schedule(new JobInfo.Builder(PERIODIC, cn)
                        .setPeriodic(3 * 3600 * 1000L)
                        .setRequiresBatteryNotLow(true)
                        .setPersisted(true)
                        .build());
        } catch (Throwable ignored) { }
    }

    @Override public boolean onStartJob(JobParameters p) {
        new Thread(() -> {
            try { if (!Indexer.RUNNING.get()) { mine = true; Indexer.run(this, System.currentTimeMillis() + 8 * 60_000L); } }
            finally {
                jobFinished(p, false);
                // a content-trigger job fires once: register it again (after finishing, so it doesn't stop this one)
                mine = false;
                schedule(this, true);
            }
        }, "index-job").start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters p) {
        if (mine) Indexer.stop = true;
        return false;
    }
}
