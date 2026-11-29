import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Square, Trash2 } from 'lucide-react';
import '../../styles/VoiceProblemRecorder.css';

type VoiceLanguage = 'bn-IN' | 'hi-IN' | 'en-IN';
type SpeechAlternative = { transcript: string };
type SpeechResult = { isFinal: boolean; 0: SpeechAlternative };
type SpeechResultEvent = { resultIndex: number; results: ArrayLike<SpeechResult> };
type SpeechRecognizer = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
};
type SpeechWindow = Window & { SpeechRecognition?: new () => SpeechRecognizer; webkitSpeechRecognition?: new () => SpeechRecognizer };

const languages: { code: VoiceLanguage; title: string; label: string }[] = [
  { code: 'bn-IN', title: 'বাংলা', label: 'Bengali' },
  { code: 'hi-IN', title: 'हिन्दी', label: 'Hindi' },
  { code: 'en-IN', title: 'English', label: 'English' },
];

export default function VoiceProblemRecorder({
  onAudioChange,
  onTranscript,
  onLanguageChange,
  onRecordingChange,
}: {
  onAudioChange: (audio: Blob | null) => void;
  onTranscript: (text: string) => void;
  onLanguageChange: (language: VoiceLanguage) => void;
  onRecordingChange: (recording: boolean) => void;
}) {
  const [language, setLanguage] = useState<VoiceLanguage>('en-IN');
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState('');
  const [transcript, setTranscript] = useState('');
  const [status, setStatus] = useState('Choose a language and record your report.');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognizer | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finalTextRef = useRef('');
  const audioUrlRef = useRef('');
  const discardRecordingRef = useRef(false);
  const stopRef = useRef<() => void>(() => undefined);

  const stopRecording = useCallback(() => {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.requestData();
      recorderRef.current.stop();
    }
    try { recognitionRef.current?.stop(); } catch { /* Recognition may already have ended. */ }
    recognitionRef.current = null;
    setRecording(false);
    onRecordingChange(false);
  }, [onRecordingChange]);

  useEffect(() => { stopRef.current = stopRecording; }, [stopRecording]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => setSeconds(current => {
      if (current >= 89) { window.setTimeout(() => stopRef.current(), 0); return 90; }
      return current + 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => () => {
    try { recognitionRef.current?.stop(); } catch { /* Unmount cleanup. */ }
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    streamRef.current?.getTracks().forEach(track => track.stop());
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
  }, []);

  async function startRecording() {
    setStatus('Requesting microphone…');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setStatus('Audio recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = '';
        setAudioUrl('');
        onAudioChange(null);
        onTranscript('');
        setTranscript('');
        finalTextRef.current = '';
      }
      chunksRef.current = [];
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      recorder.ondataavailable = event => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || chunksRef.current[0]?.type || 'audio/webm';
        const extension = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('ogg') ? 'ogg' : 'webm';
        const blob = new File(chunksRef.current, `voice-report.${extension}`, { type: mimeType });
        if (blob.size > 0 && !discardRecordingRef.current) {
          setAudioUrl(previous => { if (previous) URL.revokeObjectURL(previous); const next = URL.createObjectURL(blob); audioUrlRef.current = next; return next; });
          onAudioChange(blob);
          setStatus('Recording saved. Preview it or re-record.');
        } else if (!discardRecordingRef.current) {
          onAudioChange(null);
          setStatus('No audio was captured. Please record again and allow microphone access.');
        }
        discardRecordingRef.current = false;
        stream.getTracks().forEach(track => track.stop());
        if (streamRef.current === stream) streamRef.current = null;
      };
      recorder.start(250);
      discardRecordingRef.current = false;
      setSeconds(0);
      setRecording(true);
      onRecordingChange(true);
      setStatus('Recording. Speak clearly; the limit is 1 minute 30 seconds.');

      const speechWindow = window as SpeechWindow;
      const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
      if (!Recognition) {
        setStatus('Recording audio. Live transcription is not supported by this browser.');
        return;
      }
      const recognition = new Recognition();
      recognition.lang = language;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = event => {
        let interim = '';
        let newFinal = '';
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          if (result.isFinal) newFinal += result[0].transcript.trim() + ' ';
          else interim += result[0].transcript;
        }
        if (newFinal.trim()) {
          finalTextRef.current = `${finalTextRef.current} ${newFinal}`.trim();
          setTranscript(finalTextRef.current);
          onTranscript(newFinal.trim());
        }
        if (interim) setStatus(`Listening: ${interim}`);
        else if (finalTextRef.current) setStatus('Recording and transcribing…');
      };
      recognition.onerror = () => setStatus('Audio is recording; live transcription stopped or is unavailable.');
      recognitionRef.current = recognition;
      try { recognition.start(); } catch { setStatus('Audio is recording; live transcription could not start.'); }
    } catch {
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      onRecordingChange(false);
      setStatus('Microphone access was denied or unavailable. Check browser permissions.');
    }
  }

  function clearRecording() {
    discardRecordingRef.current = true;
    stopRecording();
    setAudioUrl(previous => { if (previous) URL.revokeObjectURL(previous); audioUrlRef.current = ''; return ''; });
    onAudioChange(null);
    onTranscript('');
    setTranscript('');
    finalTextRef.current = '';
    setSeconds(0);
    setStatus('Recording removed. You can record again.');
  }

  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  return <section className="voice-recorder" aria-label="Voice problem recorder">
    <div className="voice-recorder-heading"><div><strong>Record your problem</strong><span>Audio is saved with the report; speech recognition fills the description.</span></div><span className={`voice-timer ${recording ? 'is-recording' : ''}`}>{time} / 01:30</span></div>
    <div className="voice-language-pills" role="group" aria-label="Recording language">
      {languages.map(item => <button key={item.code} type="button" aria-pressed={language === item.code} disabled={recording} onClick={() => { setLanguage(item.code); onLanguageChange(item.code); }}><b>{item.title}</b><span>{item.label}</span></button>)}
    </div>
    <div className={`voice-waveform ${recording ? 'is-recording' : ''}`} aria-hidden="true">{Array.from({ length: 24 }, (_, index) => <i key={index} style={{ animationDelay: `${(index % 8) * -0.12}s` }} />)}</div>
    <div className="voice-recorder-actions">
      {!recording ? <button type="button" className="voice-record-button" onClick={() => void startRecording()}><Mic size={16} /> {audioUrl ? 'Record again' : 'Start recording'}</button> : <button type="button" className="voice-stop-button" onClick={stopRecording}><Square size={15} fill="currentColor" /> Stop recording</button>}
      {audioUrl && <><audio controls preload="metadata" src={audioUrl} aria-label="Preview voice report" /><button type="button" className="voice-delete-button" onClick={clearRecording} aria-label="Delete recording"><Trash2 size={16} /></button></>}
    </div>
    {transcript && <p className="voice-transcript"><strong>Transcript</strong> {transcript}</p>}
    <p className="voice-recorder-status" role="status">{status}</p>
  </section>;
}
