import com.sedmelluq.discord.lavaplayer.player.*;
import com.sedmelluq.discord.lavaplayer.source.soundcloud.*;
import com.sedmelluq.discord.lavaplayer.tools.FriendlyException;
import com.sedmelluq.discord.lavaplayer.tools.io.HttpClientTools;
import com.sedmelluq.discord.lavaplayer.track.*;
import java.util.List;
import java.util.concurrent.TimeUnit;

public class Probe {
    public static void main(String[] args) throws Exception {
        var formats = new DefaultSoundCloudFormatHandler();
        var url = args[0] + "/lookup";
        var format = new DefaultSoundCloudTrackFormat("fixture", "hls", "audio/mp4; codecs=\"mp4a.40.2\"", url);
        var encrypted = new DefaultSoundCloudTrackFormat("fixture", "ctr-encrypted-hls", "audio/mp4", url);
        var mp3 = new DefaultSoundCloudTrackFormat("fixture", "progressive", "audio/mpeg", url);
        if (formats.chooseBestFormat(List.of(format)) != format || formats.chooseBestFormat(List.of(mp3, format)) != mp3) {
            throw new AssertionError("Ordinary AAC accepted and legacy MP3 preferred");
        }
        try {
            formats.chooseBestFormat(List.of(encrypted));
            throw new AssertionError("Encrypted HLS was accepted");
        } catch (FriendlyException expected) {
            if (!expected.getMessage().contains("DRM-protected")) throw expected;
        }
        var info = new AudioTrackInfo("Fixture", "Fixture", 9000L, "fixture", false, args[0]);
        var manager = new DefaultAudioPlayerManager();
        var player = manager.createPlayer();
        var http = HttpClientTools.createDefaultThreadLocalManager();
        int received = 0;
        try (var connection = http.getInterface()) {
            var track = new SoundCloudM3uAudioTrack(info, connection, formats.getM3uInfo(formats.buildFormatIdentifier(format)));
            player.playTrack(track);
            for (int attempt = 0; attempt < 30; attempt++) {
                var frame = player.provide(500, TimeUnit.MILLISECONDS);
                if (frame == null || frame.isTerminator()) break;
                received += frame.getDataLength();
            }
            if (received < 1000) throw new AssertionError("No decoded audio frames: " + received);
            track.setPosition(5000);
            boolean resumed = false;
            for (int attempt = 0; attempt < 100; attempt++) {
                var frame = player.provide(500, TimeUnit.MILLISECONDS);
                if (frame == null || frame.isTerminator()) break;
                if (frame.getTimecode() >= 5000 && frame.getDataLength() > 0) {
                    resumed = true;
                    break;
                }
            }
            if (!resumed) throw new AssertionError("No decoded audio frames after seek");
            System.out.println("Decoded AAC bytes=" + received + ", seek passed, DRM rejected");
        } finally {
            player.destroy();
            manager.shutdown();
            http.close();
        }
    }
}
