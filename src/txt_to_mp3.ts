import fs from 'node:fs';
import fsProm from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { finished } from 'node:stream/promises';
import commandLineArgs from 'command-line-args'

const optionDefinitions = [
  { name: 'start', type: Number },
  { name: 'end', type: Number },
  { name: 'source', type: String, },
  { name: 'target', type: String, },
  { name: 'ttsUrl', type: String, defaultValue: "http://localhost:5050/v1/audio/speech", },
  { name: 'ttsToken', type: String, defaultValue: "your_api_key_here", },
  { name: 'ttsVoice', type: String, defaultValue: "uk-UA-OstapNeural", }
]

const getFiles = async (directory: string) => {
    return await fsProm.readdir(directory);
} 

const readFile = async (path: string) => {
    return await fsProm.readFile(path, {encoding: "utf-8"});
}

const voiceOver = async (content: string, ttsUrl: string, ttsToken: string, ttsVoice: string) 
        : Promise<ReadableStream<any>> => {
    const res = await fetch(ttsUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${ttsToken}`
        },
        body: JSON.stringify({
          "model": "tts-1",
          "input": content,
          "voice": ttsVoice
        })
    });
    if (!res.ok) {
      console.error(res.statusText);
      throw new Error("Voice over exception");
    }
    if (res.body) {
        return res.body;
    }
    throw new Error("Voice over empty response");
}

const saveFile = async (file: ReadableStream<any>, path: string) => {
    const fileStream = fs.createWriteStream(path, { flags: 'wx' });
    await finished(Readable.fromWeb(file as any).pipe(fileStream));
}

const getChapterInfo = (directory: string, fileName: string) => {
    const validName = fileName.replace(".txt", "");
    const chapterNumber = parseFloat(validName.split("_")[0]);
    const fullPath = join(directory, fileName);
    return {
        chapterNumber,
        validName,
        fileName,
        fullPath
    };
}

const main = async () => {
    const options = commandLineArgs(optionDefinitions);
    const sourceDirectory = options.source;
    const targetDirectory = options.target;
    const startChapter = options.start;
    const endChapter = options.end;
    const ttsUrl = options.ttsUrl;
    const ttsToken = options.ttsToken;
    const ttsVoice = options.ttsVoice;
    console.log(sourceDirectory, targetDirectory, startChapter, endChapter);
    if (!sourceDirectory || !targetDirectory || typeof startChapter !== 'number' || typeof endChapter !== 'number') {
        return;
    }
    const files = await getFiles(sourceDirectory);
    const chapters = files.map(x => getChapterInfo(sourceDirectory, x))
        .filter(x => x.chapterNumber >= startChapter && x.chapterNumber <= endChapter)
        .sort((x, y) => x.chapterNumber - y.chapterNumber);
    for (let i = 0; i < chapters.length; i++) {
        const chapter = chapters[i];
        const outputFileName = `${chapter.validName}.mp3`;
        const outputFilePath = join(targetDirectory, outputFileName);
        if (fs.existsSync(outputFilePath)) {
            continue;
        }
        const startTime = new Date();
        const content = await readFile(chapter.fullPath);
        console.log(startTime.toISOString(), "START", chapter.chapterNumber, outputFileName);
        const stream = await voiceOver(content, ttsUrl, ttsToken, ttsVoice);
        await saveFile(stream, outputFilePath);
        const endTime = new Date();
        const durationSeconds = (endTime.getTime() - startTime.getTime()) / 1000;
        console.log(endTime.toISOString(), "END", `Duration ${durationSeconds} seconds`, chapter.validName);
    }
}

main();