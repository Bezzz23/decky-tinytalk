// Optional macOS-only test fixture generator. No microphone or playback.
// Input: locale, tab, phrase. Output: sample rate, tab, base64 mono float PCM.
import AVFoundation
let speaker = AVSpeechSynthesizer()
let rate = Float(CommandLine.arguments.dropFirst().first ?? "1") ?? 1
func nextClip() {
    guard let line = readLine() else { exit(0) }
    let parts = line.split(separator: "\t", maxSplits: 1)
    guard parts.count == 2, let voice = AVSpeechSynthesisVoice(language: String(parts[0])) else { exit(1) }
    let utterance = AVSpeechUtterance(string: String(parts[1]))
    utterance.voice = voice
    utterance.rate = AVSpeechUtteranceDefaultSpeechRate * rate
    var buffer = Data()
    speaker.write(utterance) { audio in
        guard let pcm = audio as? AVAudioPCMBuffer else { exit(2) }
        if pcm.frameLength <= 1 {
            guard !buffer.isEmpty else { exit(3) }
            print("\(Int(pcm.format.sampleRate))\t\(buffer.base64EncodedString())")
            fflush(stdout)
            DispatchQueue.main.async { nextClip() }
        } else if let channels = pcm.floatChannelData, pcm.format.channelCount == 1 {
            buffer.append(Data(bytes: channels[0], count: Int(pcm.frameLength)*4))
        } else { exit(4) }
    }
}
nextClip()
RunLoop.main.run(until: Date(timeIntervalSinceNow: 180))
exit(5)
