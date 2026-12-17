package io.github.ahmedamgod.hsetraining;

import android.os.Bundle;
import android.os.CancellationSignal;
import android.webkit.JavascriptInterface;

import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;

import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.json.JSONObject;

import io.github.ahmedamgod.shared.WebShell;

/**
 * The whole app: the shared WebShell (/shared/android/web) showing the live website. Gate id "training" in gate.json.
 * Plus window.HSEGoogle.pick(): the phone's Google account sheet (Credential Manager). The ID token (audience = the
 * website's web client id) goes back to window.__hseGoogle(token, error), and the site signs in to Firebase with it.
 * Needs an Android OAuth client in Google Cloud for this package + the SHA-1 of hsetraining.jks.
 */
public class MainActivity extends WebShell {
    static final String WEB_CLIENT_ID = "867206873930-b210g0f5864lvebvoocj0v78amsn4m0o.apps.googleusercontent.com";

    @Override protected String startUrl() { return "https://ahmedamgod.github.io/training/"; }
    @Override protected String gateId() { return "training"; }
    @Override protected String backgroundColor() { return "#08111F"; }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web.addJavascriptInterface(new GoogleBridge(), "HSEGoogle");
    }

    class GoogleBridge {
        @JavascriptInterface public void pick() { runOnUiThread(MainActivity.this::pickAccount); }
    }

    private void pickAccount() {
        String url = web.getUrl();
        if (url == null || !url.startsWith("https://ahmedamgod.github.io/training/")) { answer(null, "bad page"); return; }
        GetGoogleIdOption opt = new GetGoogleIdOption.Builder()
                .setServerClientId(WEB_CLIENT_ID)
                .setFilterByAuthorizedAccounts(false)
                .setAutoSelectEnabled(false)
                .build();
        GetCredentialRequest req = new GetCredentialRequest.Builder().addCredentialOption(opt).build();
        CredentialManager.create(this).getCredentialAsync(this, req, new CancellationSignal(), getMainExecutor(),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override public void onResult(GetCredentialResponse r) {
                        Credential c = r.getCredential();
                        if (c instanceof CustomCredential && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
                            try { answer(GoogleIdTokenCredential.createFrom(c.getData()).getIdToken(), null); }
                            catch (Exception e) { answer(null, String.valueOf(e.getMessage())); }
                        } else answer(null, "no google account");
                    }
                    @Override public void onError(GetCredentialException e) {
                        if (e instanceof GetCredentialCancellationException) answer(null, "cancel");
                        else if (e instanceof NoCredentialException) answer(null, "none");
                        else answer(null, e.getClass().getSimpleName() + ": " + e.getMessage());
                    }
                });
    }

    private void answer(String token, String err) {
        String js = "window.__hseGoogle&&window.__hseGoogle(" + JSONObject.quote(token == null ? "" : token) + "," + JSONObject.quote(err == null ? "" : err) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }
}
