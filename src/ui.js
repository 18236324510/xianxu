import {
  Guitar,
  Music2,
  Library,
  ChartNoAxesColumn,
  AudioLines,
  Plus,
  Download,
  Share,
  Upload,
  Heart,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Minus,
  Maximize,
  Minimize,
  SlidersHorizontal,
  Volume2,
  Volume1,
  VolumeX,
  Repeat2,
  Repeat,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Keyboard,
  Clock3,
  Timer,
  Settings2,
  Check,
  X,
  CircleHelp,
  Info,
  BookOpen,
  Trash2,
  FileMusic,
  FileText,
  Headphones,
  Mic,
  ArrowRight,
  Search,
  RotateCcw,
  SquarePen,
  Turtle,
  Music,
  MousePointerClick,
  ListMusic,
  Printer,
  CirclePlay,
  Disc3,
  PenLine,
  CloudUpload,
  FileAudio,
  Target,
  Bolt,
  AudioWaveform,
  MoreHorizontal,
  Rows3,
  Sun,
  Star,
  ChartColumn,
  Activity,
  FolderOpen,
  CheckCircle2,
  DownloadCloud,
  PanelRight,
  ChevronsRight,
  Layers2,
  Gauge,
  ArrowDown,
  ArrowUp,
  MousePointer2,
  Box,
  Maximize2,
  Minimize2,
  Tags,
} from 'lucide'
const icons = {
  Guitar,
  Music2,
  Library,
  ChartNoAxesColumn,
  AudioLines,
  Plus,
  Download,
  Share,
  Upload,
  Heart,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Minus,
  Maximize,
  Minimize,
  SlidersHorizontal,
  Volume2,
  Volume1,
  VolumeX,
  Repeat2,
  Repeat,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Keyboard,
  Clock3,
  Timer,
  Settings2,
  Check,
  X,
  CircleHelp,
  Info,
  BookOpen,
  Trash2,
  FileMusic,
  FileText,
  Headphones,
  Mic,
  ArrowRight,
  Search,
  RotateCcw,
  SquarePen,
  Turtle,
  Music,
  MousePointerClick,
  ListMusic,
  Printer,
  CirclePlay,
  Disc3,
  PenLine,
  CloudUpload,
  FileAudio,
  Target,
  Bolt,
  AudioWaveform,
  MoreHorizontal,
  Rows3,
  Sun,
  Star,
  ChartColumn,
  Activity,
  FolderOpen,
  CheckCircle2,
  DownloadCloud,
  PanelRight,
  ChevronsRight,
  Layers2,
  Gauge,
  ArrowDown,
  ArrowUp,
  MousePointer2,
  Box,
  Maximize2,
  Minimize2,
  Tags,
}
export const $ = (selector, root = document) => root.querySelector(selector)
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x]
  )
export const fmt = (t) =>
  [Math.floor(t / 60), Math.floor(t % 60)].map((x) => String(Math.max(0, x)).padStart(2, '0')).join(':')
export function icon(name, size = 18, fill = false) {
  const paths =
    name === 'Metro'
      ? '<path d="M3 21 7.8 3h6.4l5 18zm2-5h12M10 16 20 4m-5.7 4 3.6 3"/>'
      : name === 'Tune'
        ? '<path d="M6.5 2v8a5.5 5.5 0 0 0 11 0V2M12 15.5V22M10 22h4"/>'
        : icons[name][2]
            .map(
              ([tag, attrs]) =>
                '<' +
                tag +
                ' ' +
                Object.entries(attrs)
                  .map(([k, v]) => k + '="' + v + '"')
                  .join(' ') +
                '/>'
            )
            .join('')
  return (
    '<svg aria-hidden="true" class="icon" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="' +
    (fill ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
    paths +
    '</svg>'
  )
}
export function btn(id, ico, label = '', cls = '', tip = '', size = 18) {
  return `<button type="button" data-act="${id}" class="${cls}" ${tip ? 'title="' + tip + '" aria-label="' + tip + '"' : ''}>${ico ? icon(ico, size) : ''}${label}</button>`
}
export const toggle = (id, label, state) =>
  `<button class="setting" data-act="${id}" role="switch" aria-checked="${state}"><span>${label}</span><i class="switch ${state ? 'on' : ''}"></i></button>`
export const pretty = (s) => esc(s).replaceAll('b', '♭').replaceAll('#', '♯')
export const sectionLetter = (i) =>
  String.fromCharCode(65 + (i % 26)) + (i < 26 ? '' : 1 + Math.floor(i / 26))
