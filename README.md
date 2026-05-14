# audiobook-tools

## EPUB to TXT Converter
CLI utility for converting `.epub` books into separate `.txt` files.

### Usage

```bash
node dist/epub_to_txt.js --source "./book.epub" --target "./output"
```

### Parameters

| Parameter | Default | Description |
|---|---|---|
| `--source` | - | Source `.epub` file |
| `--target` | - | Output directory for `.txt` files |

## TXT to MP3 Converter
CLI utility for converting `.txt` chapters into `.mp3` audio files using `openai-edge-tts`.

### Requirements

Before running the converter, start the `openai-edge-tts` container:

```bash
docker run -d -p 5050:5050 -e API_KEY=your_api_key_here -e PORT=5050 travisvn/openai-edge-tts:latest
```

- `API_KEY` is used for request authorization
- This value must also be passed to `--ttsToken`

### Usage

```bash
node dist/txt_to_mp3.js \
  --source "./chapters" \
  --target "./audio" \
  --start 1 \
  --end 100 \
  --ttsToken "your_api_key_here"
```

### Parameters

| Parameter | Default | Description |
|---|---|---|
| `--source` | - | Source directory with `.txt` files |
| `--target` | - | Output directory for `.mp3` files |
| `--start` | - | Start chapter number |
| `--end` | - | End chapter number |
| `--ttsUrl` | `http://localhost:5050/v1/audio/speech` | URL of the `openai-edge-tts` server |
| `--ttsToken` | `your_api_key_here` | API key specified in `API_KEY` when starting the Docker container |
| `--ttsVoice` | `uk-UA-OstapNeural` | Voice used for speech generation |

## MP3 to MP4 Converter

CLI utility for converting `.mp3` chapter files into `.mp4` videos using static background images.

### Requirements

- Make sure you have ffmpeg installed on your system

### Usage

```bash
node dist/mp3_to_mp4.js \
  --source "./audio" \
  --target "./video" \
  --start 1 \
  --end 100 \
  --background "./background.png" \
  --backgroundSvg "./background.svg"
```

### Parameters

| Parameter | Default | Description |
|---|---|---|
| `--source` | - | Source directory with `.mp3` files |
| `--target` | - | Output directory |
| `--start` | `0` | Start chapter number |
| `--end` | - | End chapter number |
| `--separatorSeconds` | `1` | Silence duration between chapters |
| `--background` | - | Background image path |
| `--backgroundSvg` | - | SVG template path used as overlay |

### SVG Variables

Supported placeholders inside SVG:

```text
{{CHAPTER_NUMBER}}
```

Example:

```svg
<text>{{CHAPTER_NUMBER}}</text>
```

### Output Structure

```text
video/
└── 1-10/
    ├── 1.mp4
    ├── 1.png
    ├── 2.mp4
    ├── 2.png
    ├── ...
    ├── 1-10.mp4
    └── 1-10.txt
```

### Metadata File

Generated `.txt` file contains timestamps for chapters:

```text
00:00:00 Розділ 1
00:10:25 Розділ 2
00:21:14 Розділ 3
```