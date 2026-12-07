package io.github.ahmedamgod.tawasol;

import android.content.Context;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.Socket;
import java.net.URL;
import java.net.URLEncoder;
import java.security.KeyStore;
import java.security.Provider;
import java.security.Security;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

/**
 * HTTPS that works on Android 4.4: Conscrypt (bundled) gives TLS 1.2/1.3 with modern ciphers, and the trust
 * check falls back to a few bundled root certificates (res/raw/roots.pem) when the phone's own list is too old.
 */
final class Net {

    private static SSLSocketFactory factory;

    private Net() { }

    static synchronized void init(Context c) {
        if (factory != null) return;
        X509TrustManager tm = trustManager(c);
        SSLSocketFactory f = null;
        try {
            Provider p = org.conscrypt.Conscrypt.newProvider();
            Security.insertProviderAt(p, 1);
            SSLContext ctx = SSLContext.getInstance("TLS", p);
            ctx.init(null, new TrustManager[]{tm}, null);
            f = ctx.getSocketFactory();
        } catch (Throwable t) {
            // Conscrypt's native part failed to load: use the phone's own TLS, with TLS 1.2 switched on.
            try {
                SSLContext ctx = SSLContext.getInstance("TLSv1.2");
                ctx.init(null, new TrustManager[]{tm}, null);
                f = ctx.getSocketFactory();
            } catch (Throwable ignored) { }
        }
        if (f != null) {
            factory = new Tls12(f);
            HttpsURLConnection.setDefaultSSLSocketFactory(factory);
        }
    }

    /** POST form fields, return the body (also for HTTP errors). */
    static String post(String url, Map<String, String> fields, int readTimeoutMs) throws Exception {
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, String> e : fields.entrySet()) {
            if (sb.length() > 0) sb.append('&');
            sb.append(URLEncoder.encode(e.getKey(), "UTF-8")).append('=')
              .append(URLEncoder.encode(e.getValue(), "UTF-8"));
        }
        byte[] body = sb.toString().getBytes("UTF-8");
        HttpsURLConnection con = (HttpsURLConnection) new URL(url).openConnection();
        if (factory != null) con.setSSLSocketFactory(factory);
        con.setConnectTimeout(20000);
        con.setReadTimeout(readTimeoutMs);
        con.setDoOutput(true);
        con.setRequestMethod("POST");
        con.setRequestProperty("Content-Type", "application/x-www-form-urlencoded; charset=utf-8");
        con.setFixedLengthStreamingMode(body.length);
        try {
            OutputStream os = con.getOutputStream();
            os.write(body);
            os.close();
            int code = con.getResponseCode();
            InputStream in = code >= 400 ? con.getErrorStream() : con.getInputStream();
            if (in == null) throw new Exception("HTTP " + code);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            in.close();
            return out.toString("UTF-8");
        } finally {
            con.disconnect();
        }
    }

    /** POST multipart/form-data: text fields + one file. Returns the body (also for HTTP errors). */
    static String postFile(String url, Map<String, String> fields, String fileField, java.io.File file,
                           String fileName, String mime) throws Exception {
        String boundary = "----tawasol" + System.currentTimeMillis();
        ByteArrayOutputStream head = new ByteArrayOutputStream();
        for (Map.Entry<String, String> e : fields.entrySet()) {
            head.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + e.getKey() + "\"\r\n"
                    + "Content-Type: text/plain; charset=utf-8\r\n\r\n").getBytes("UTF-8"));
            head.write(e.getValue().getBytes("UTF-8"));
            head.write("\r\n".getBytes("UTF-8"));
        }
        head.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + fileField + "\"; filename=\""
                + fileName.replace("\"", "") + "\"\r\nContent-Type: " + mime + "\r\n\r\n").getBytes("UTF-8"));
        byte[] h = head.toByteArray();
        byte[] tail = ("\r\n--" + boundary + "--\r\n").getBytes("UTF-8");
        long total = h.length + file.length() + tail.length;

        HttpsURLConnection con = (HttpsURLConnection) new URL(url).openConnection();
        if (factory != null) con.setSSLSocketFactory(factory);
        con.setConnectTimeout(20000);
        con.setReadTimeout(180000);
        con.setDoOutput(true);
        con.setRequestMethod("POST");
        con.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + boundary);
        con.setFixedLengthStreamingMode((int) total);
        try {
            OutputStream os = con.getOutputStream();
            os.write(h);
            java.io.FileInputStream in = new java.io.FileInputStream(file);
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
            in.close();
            os.write(tail);
            os.close();
            int code = con.getResponseCode();
            InputStream rin = code >= 400 ? con.getErrorStream() : con.getInputStream();
            if (rin == null) throw new Exception("HTTP " + code);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            while ((n = rin.read(buf)) > 0) out.write(buf, 0, n);
            rin.close();
            return out.toString("UTF-8");
        } finally {
            con.disconnect();
        }
    }

    /** Open a GET, following redirects by hand (github.com → its file servers) so our TLS is kept. */
    private static HttpsURLConnection openGet(String url) throws Exception { return openGet(url, 60000); }

    static HttpsURLConnection openGet(String url, int readTimeoutMs) throws Exception {
        for (int hop = 0; hop < 6; hop++) {
            HttpsURLConnection con = (HttpsURLConnection) new URL(url).openConnection();
            if (factory != null) con.setSSLSocketFactory(factory);
            con.setInstanceFollowRedirects(false);
            con.setConnectTimeout(20000);
            con.setReadTimeout(readTimeoutMs);
            con.setRequestProperty("Cache-Control", "no-cache");
            int code = con.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = con.getHeaderField("Location");
                con.disconnect();
                if (loc == null) throw new Exception("HTTP " + code);
                url = new URL(new URL(url), loc).toString();
                continue;
            }
            if (code != 200) { con.disconnect(); throw new Exception("HTTP " + code); }
            return con;
        }
        throw new Exception("too many redirects");
    }

    /** POST a raw text body (ntfy publish). */
    static String postRaw(String url, String text) throws Exception {
        byte[] body = text.getBytes("UTF-8");
        HttpsURLConnection con = (HttpsURLConnection) new URL(url).openConnection();
        if (factory != null) con.setSSLSocketFactory(factory);
        con.setConnectTimeout(15000);
        con.setReadTimeout(20000);
        con.setDoOutput(true);
        con.setRequestMethod("POST");
        con.setRequestProperty("Content-Type", "text/plain; charset=utf-8");
        con.setFixedLengthStreamingMode(body.length);
        try {
            OutputStream os = con.getOutputStream();
            os.write(body);
            os.close();
            int code = con.getResponseCode();
            InputStream in = code >= 400 ? con.getErrorStream() : con.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            if (in != null) {
                byte[] buf = new byte[4096];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                in.close();
            }
            if (code >= 400) throw new Exception("HTTP " + code + " " + out.toString("UTF-8"));
            return out.toString("UTF-8");
        } finally {
            con.disconnect();
        }
    }

    /** GET a small text (e.g. version.json). */
    static String getText(String url) throws Exception {
        HttpsURLConnection con = openGet(url);
        try {
            InputStream in = con.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            in.close();
            return out.toString("UTF-8");
        } finally {
            con.disconnect();
        }
    }

    /** GET a URL into a file (written to file.part first, renamed when complete). */
    static void download(String url, java.io.File to) throws Exception {
        HttpsURLConnection con = openGet(url);
        try {
            java.io.File part = new java.io.File(to.getPath() + ".part");
            InputStream in = con.getInputStream();
            java.io.FileOutputStream out = new java.io.FileOutputStream(part);
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            out.close();
            in.close();
            long want = con.getContentLength();
            if (want > 0 && part.length() != want) { part.delete(); throw new Exception("incomplete"); }
            to.delete();
            if (!part.renameTo(to)) throw new Exception("rename");
        } finally {
            con.disconnect();
        }
    }

    // ------------------------------------------------------------------ trust

    private static X509TrustManager trustManager(Context c) {
        X509TrustManager system = null, bundled = null;
        try {
            TrustManagerFactory tmf = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            tmf.init((KeyStore) null);
            system = firstX509(tmf.getTrustManagers());
        } catch (Throwable ignored) { }
        try {
            KeyStore ks = KeyStore.getInstance(KeyStore.getDefaultType());
            ks.load(null, null);
            InputStream in = c.getResources().openRawResource(R.raw.roots);
            Collection<? extends java.security.cert.Certificate> certs =
                    CertificateFactory.getInstance("X.509").generateCertificates(in);
            in.close();
            int i = 0;
            for (java.security.cert.Certificate cert : certs) ks.setCertificateEntry("root" + (i++), cert);
            TrustManagerFactory tmf = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            tmf.init(ks);
            bundled = firstX509(tmf.getTrustManagers());
        } catch (Throwable ignored) { }
        return new Either(system, bundled);
    }

    private static X509TrustManager firstX509(TrustManager[] tms) {
        for (TrustManager t : tms) if (t instanceof X509TrustManager) return (X509TrustManager) t;
        return null;
    }

    private static final class Either implements X509TrustManager {
        private final X509TrustManager a, b;

        Either(X509TrustManager a, X509TrustManager b) { this.a = a; this.b = b; }

        @Override public void checkClientTrusted(X509Certificate[] chain, String authType) throws CertificateException {
            if (a != null) a.checkClientTrusted(chain, authType);
            else if (b != null) b.checkClientTrusted(chain, authType);
            else throw new CertificateException("no trust manager");
        }

        @Override public void checkServerTrusted(X509Certificate[] chain, String authType) throws CertificateException {
            CertificateException first = null;
            if (a != null) {
                try { a.checkServerTrusted(chain, authType); return; } catch (CertificateException e) { first = e; }
            }
            if (b != null) {
                try { b.checkServerTrusted(chain, authType); return; } catch (CertificateException e) { if (first == null) first = e; }
            }
            throw first != null ? first : new CertificateException("no trust manager");
        }

        @Override public X509Certificate[] getAcceptedIssuers() {
            List<X509Certificate> all = new ArrayList<>();
            if (a != null) for (X509Certificate x : a.getAcceptedIssuers()) all.add(x);
            if (b != null) for (X509Certificate x : b.getAcceptedIssuers()) all.add(x);
            return all.toArray(new X509Certificate[0]);
        }
    }

    // ------------------------------------------------------------------ TLS 1.2 on

    /** Turns on every TLS 1.2+ protocol the socket supports (KitKat has 1.2 but leaves it off). */
    private static final class Tls12 extends SSLSocketFactory {
        private final SSLSocketFactory d;

        Tls12(SSLSocketFactory d) { this.d = d; }

        private Socket on(Socket s) {
            if (s instanceof SSLSocket) {
                SSLSocket ss = (SSLSocket) s;
                List<String> want = new ArrayList<>();
                for (String p : ss.getSupportedProtocols()) {
                    if (p.equals("TLSv1.2") || p.equals("TLSv1.3") || p.equals("TLSv1.1")) want.add(p);
                }
                if (!want.isEmpty()) ss.setEnabledProtocols(want.toArray(new String[0]));
            }
            return s;
        }

        @Override public String[] getDefaultCipherSuites() { return d.getDefaultCipherSuites(); }
        @Override public String[] getSupportedCipherSuites() { return d.getSupportedCipherSuites(); }
        @Override public Socket createSocket(Socket s, String host, int port, boolean autoClose) throws java.io.IOException { return on(d.createSocket(s, host, port, autoClose)); }
        @Override public Socket createSocket(String host, int port) throws java.io.IOException { return on(d.createSocket(host, port)); }
        @Override public Socket createSocket(String host, int port, InetAddress la, int lp) throws java.io.IOException { return on(d.createSocket(host, port, la, lp)); }
        @Override public Socket createSocket(InetAddress host, int port) throws java.io.IOException { return on(d.createSocket(host, port)); }
        @Override public Socket createSocket(InetAddress a, int port, InetAddress la, int lp) throws java.io.IOException { return on(d.createSocket(a, port, la, lp)); }
    }
}
