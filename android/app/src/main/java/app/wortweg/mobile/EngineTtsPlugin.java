package app.wortweg.mobile;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Voz por um motor de TTS escolhido pelo jogador (Sherpa-ONNX, RHVoice, Google...).
 * Thread-safe, com warmUp, descarte de fila acumulada e timeout de segurança para
 * nunca travar a leitura no JS.
 */
@CapacitorPlugin(name = "EngineTts")
public class EngineTtsPlugin extends Plugin {

    private static final long SPEAK_TIMEOUT_MS = 18_000L;

    private final Object lock = new Object();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, PluginCall> pending = new HashMap<>();
    private final Map<String, Runnable> timeouts = new HashMap<>();

    private TextToSpeech tts;
    private String engine;
    private boolean ready;
    private Runnable queuedSpeak;
    private PluginCall queuedCall;
    private int nextId = 0;

    @PluginMethod
    public void getEngines(PluginCall call) {
        TextToSpeech probe = new TextToSpeech(getContext(), status -> {});
        JSArray list = new JSArray();
        for (TextToSpeech.EngineInfo e : probe.getEngines()) {
            JSObject o = new JSObject();
            o.put("id", e.name);
            o.put("label", e.label);
            list.put(o);
        }
        String def = probe.getDefaultEngine();
        probe.shutdown();
        JSObject ret = new JSObject();
        ret.put("engines", list);
        ret.put("default", def);
        call.resolve(ret);
    }

    @PluginMethod
    public void warmUp(PluginCall call) {
        String wanted = call.getString("engine", "");
        String lang = call.getString("lang", "de-DE");
        synchronized (lock) {
            if (tts != null && ready && wanted.equals(engine)) {
                call.resolve();
                return;
            }
            initEngineLocked(wanted, () -> {
                synchronized (lock) {
                    if (tts != null && ready) {
                        tts.setLanguage(Locale.forLanguageTag(lang));
                    }
                }
                call.resolve();
            }, null);
        }
    }

    private void initEngineLocked(String wanted, Runnable onReady, PluginCall errorCall) {
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Exception ignored) {}
        }
        resolveAllLocked();
        ready = false;
        engine = wanted;
        final TextToSpeech[] holder = new TextToSpeech[1];
        TextToSpeech created = new TextToSpeech(getContext(), status -> {
            Runnable toRun;
            synchronized (lock) {
                if (tts != holder[0]) return; // motor já foi substituído
                if (status != TextToSpeech.SUCCESS) {
                    tts = null;
                    ready = false;
                    PluginCall qc = queuedCall;
                    queuedCall = null;
                    queuedSpeak = null;
                    if (qc != null) qc.reject("O motor de voz não iniciou.");
                    if (errorCall != null && errorCall != qc) errorCall.reject("O motor de voz não iniciou.");
                    return;
                }
                ready = true;
                tts.setOnUtteranceProgressListener(new Listener());
                toRun = queuedSpeak;
                queuedSpeak = null;
                queuedCall = null;
            }
            if (onReady != null) onReady.run();
            if (toRun != null) toRun.run();
        }, wanted.isEmpty() ? null : wanted);
        holder[0] = created;
        tts = created;
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        String wanted = call.getString("engine", "");
        float rate = call.getFloat("rate", 1f);
        String lang = call.getString("lang", "de-DE");

        Runnable action = () -> performSpeak(call, text, rate, lang);
        synchronized (lock) {
            if (tts != null && ready && wanted.equals(engine)) {
                // Pronto: executa direto
            } else {
                // Descarta fala anterior que ainda aguardava inicialização
                if (queuedCall != null) queuedCall.resolve();
                queuedCall = call;
                queuedSpeak = action;
                if (tts == null || !wanted.equals(engine)) {
                    initEngineLocked(wanted, null, call);
                }
                return;
            }
        }
        action.run();
    }

    private void performSpeak(PluginCall call, String text, float rate, String lang) {
        synchronized (lock) {
            if (tts == null || !ready) {
                call.reject("Motor de voz indisponível.");
                return;
            }
            int ok = tts.setLanguage(Locale.forLanguageTag(lang));
            if (ok == TextToSpeech.LANG_MISSING_DATA || ok == TextToSpeech.LANG_NOT_SUPPORTED) {
                call.reject("Este motor não tem voz em alemão.");
                return;
            }
            // Resolve qualquer chamada anterior para nunca deixar Promise pendurada com QUEUE_FLUSH
            resolveAllLocked();
            tts.setSpeechRate(Math.max(0.5f, Math.min(2.0f, rate)));
            String id = "u" + (nextId++);
            pending.put(id, call);

            Runnable watchdog = () -> finish(id);
            timeouts.put(id, watchdog);
            main.postDelayed(watchdog, SPEAK_TIMEOUT_MS);

            Bundle params = new Bundle();
            int res = tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, id);
            if (res == TextToSpeech.ERROR) {
                finish(id);
            }
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        synchronized (lock) {
            if (queuedCall != null) {
                queuedCall.resolve();
                queuedCall = null;
                queuedSpeak = null;
            }
            if (tts != null) {
                try {
                    tts.stop();
                } catch (Exception ignored) {}
            }
            resolveAllLocked();
        }
        call.resolve();
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            Intent i = new Intent("com.android.settings.TTS_SETTINGS");
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("Ajustes de voz indisponíveis.");
        }
    }

    private void resolveAllLocked() {
        for (Runnable r : timeouts.values()) main.removeCallbacks(r);
        timeouts.clear();
        for (PluginCall c : pending.values()) c.resolve();
        pending.clear();
    }

    private void finish(String id) {
        PluginCall c;
        synchronized (lock) {
            Runnable r = timeouts.remove(id);
            if (r != null) main.removeCallbacks(r);
            c = pending.remove(id);
        }
        if (c != null) c.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        synchronized (lock) {
            resolveAllLocked();
            if (tts != null) {
                try {
                    tts.shutdown();
                } catch (Exception ignored) {}
                tts = null;
            }
            ready = false;
        }
    }

    private class Listener extends UtteranceProgressListener {
        @Override public void onStart(String id) {}
        @Override public void onDone(String id) { finish(id); }
        @Override public void onError(String id) { finish(id); }
        @Override public void onError(String id, int errorCode) { finish(id); }
        @Override public void onStop(String id, boolean interrupted) { finish(id); }
    }
}
