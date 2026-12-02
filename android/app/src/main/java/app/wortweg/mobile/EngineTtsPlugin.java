package app.wortweg.mobile;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Voz por um motor de TTS escolhido pelo jogador (Sherpa-ONNX, RHVoice, Google...).
 * O plugin da comunidade só usa o motor padrão do sistema; aqui o app escolhe.
 */
@CapacitorPlugin(name = "EngineTts")
public class EngineTtsPlugin extends Plugin {

    private TextToSpeech tts;
    private String engine;
    private boolean ready;
    private final List<Runnable> queue = new ArrayList<>();
    private final Map<String, PluginCall> pending = new HashMap<>();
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

    private void withEngine(String wanted, Runnable then, PluginCall call) {
        if (tts != null && ready && wanted.equals(engine)) {
            then.run();
            return;
        }
        if (tts == null || !wanted.equals(engine)) {
            if (tts != null) tts.shutdown();
            ready = false;
            queue.clear();
            engine = wanted;
            tts = new TextToSpeech(getContext(), status -> {
                if (status != TextToSpeech.SUCCESS) {
                    tts = null;
                    queue.clear();
                    call.reject("O motor de voz não iniciou.");
                    return;
                }
                ready = true;
                tts.setOnUtteranceProgressListener(new Listener());
                for (Runnable r : queue) r.run();
                queue.clear();
            }, wanted.isEmpty() ? null : wanted);
        }
        queue.add(then);
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        String wanted = call.getString("engine", "");
        float rate = call.getFloat("rate", 1f);
        String lang = call.getString("lang", "de-DE");
        withEngine(wanted, () -> {
            int ok = tts.setLanguage(Locale.forLanguageTag(lang));
            if (ok == TextToSpeech.LANG_MISSING_DATA || ok == TextToSpeech.LANG_NOT_SUPPORTED) {
                call.reject("Este motor não tem voz em alemão.");
                return;
            }
            tts.setSpeechRate(rate);
            String id = "u" + (nextId++);
            pending.put(id, call);
            Bundle params = new Bundle();
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, id);
        }, call);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null) tts.stop();
        resolveAll();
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

    private void resolveAll() {
        for (PluginCall c : pending.values()) c.resolve();
        pending.clear();
    }

    private void finish(String id) {
        PluginCall c = pending.remove(id);
        if (c != null) c.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) tts.shutdown();
        tts = null;
    }

    private class Listener extends UtteranceProgressListener {
        @Override public void onStart(String id) {}
        @Override public void onDone(String id) { finish(id); }
        @Override public void onError(String id) { finish(id); }
        @Override public void onStop(String id, boolean interrupted) { finish(id); }
    }
}
