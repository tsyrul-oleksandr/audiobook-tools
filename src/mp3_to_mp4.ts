import Ffmpeg from 'fluent-ffmpeg';
import { spawn } from 'child_process';
import fs, { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from "sharp";
import commandLineArgs from 'command-line-args';

const optionDefinitions = [
  { name: 'start', type: Number, defaultValue: 0 },
  { name: 'end', type: Number },
  { name: 'source', type: String },
  { name: 'target', type: String },
  { name: 'separatorSeconds', type: Number, defaultValue: 1 },
  { name: 'background', type: String },
  { name: 'backgroundSvg', type: String },
]

function getDuration(path: string) : Promise<number> {
    return new Promise((resolve, reject) => {
        Ffmpeg.ffprobe(path, (err, metadata) => {
            if (err) {
                reject(err);
                return;
            }
            resolve(metadata.format.duration || 0);
        });
    });
}

const createSeparatorAudioFile = async (durationSeconds: number, tmpDirectory: string) => {
    const filePath = join(tmpDirectory, `separator_${durationSeconds}_seconds.mp3`);
    if (existsSync(filePath)) {
        return filePath;
    }
    await new Promise((resolve, reject) => {
        //https://github.com/fluent-ffmpeg/node-fluent-ffmpeg/issues/1282
        const ffmpeg = spawn('ffmpeg', [
            '-f', 'lavfi',
            '-i', 'anullsrc=r=44100:cl=stereo',
            '-t', durationSeconds.toString(),
            '-c:a', 'libmp3lame',
            filePath
        ]);
        ffmpeg.on('close', code => {
            if (code === 0) {
                resolve(code)
            } else {
                reject(code)
            }
            console.log('done', code);
        });
    })
    return filePath;
}

const mergeToFile = (command: Ffmpeg.FfmpegCommand, targetPath: string, targetDirectory: string) : Promise<string> => {
    return new Promise((resolve, reject) => {
        command.on('start', function() {
            console.log('start: Command line: ', targetPath);
        })
        .on('progress', function(progress) {
            console.info(`Processing : ${progress.frames} frames done`);
        })
        .on('end', function() {
            console.log('file has been converted succesfully', targetPath);
            resolve(targetPath)
        })
        .on('error', function(err) {
            console.log('an error happened: ' + err.message);
            reject(err)
        })
        .mergeToFile(targetPath, targetDirectory)
    })
}

const saveToFile = (command: Ffmpeg.FfmpegCommand, targetPath: string) : Promise<string> => {
    return new Promise((resolve, reject) => {
        command.on('start', function() {
            console.log('start: Command line: ', targetPath);
        })
        .on('progress', function(progress) {
            console.info(`Processing : ${progress.frames} frames done`);
        })
        .on('end', function() {
            console.log('file has been converted succesfully', targetPath);
            resolve(targetPath)
        })
        .on('error', function(err) {
            console.log('an error happened: ' + err.message);
            reject(err)
        })
        .save(targetPath)
    })
}

const formatDuration = (duration: number) => {
    const hours = Math.floor(duration / 3600);
    const minutes = Math.floor((duration % 3600) / 60);
    const seconds = Math.floor(duration % 60);
    return [hours, minutes, seconds]
        .map(v => v < 10 ? "0" + v : v)
        .join(":");
}

const createBackgroundImage = async (chapterNumber: number, targetPath: string, backgroundFile: string, backgroundSvg: string) : Promise<string> => {
    const image = sharp(backgroundFile);
    const metadata = await image.metadata();
    const width = metadata.width || 720;
    const height = metadata.height || 480;
    const svgText = backgroundSvg.replaceAll("{{CHAPTER_NUMBER}}", chapterNumber.toString())
    const svgBuffer = Buffer.from(svgText);
    const resizedSvg = await sharp(svgBuffer)
        .resize(width, height)
        .png()
        .toBuffer();
    
    await image.composite([{ input: resizedSvg, top: 0, left: 0, blend: 'over' }])
        .toFile(targetPath);
    return targetPath;
}

const joinAudios = async (files: {name: string, path: string, number: number}[], targetName: string,
        targetDirectory: string, backgroundFile: string, backgroundSvgFile: string, separatorSeconds: number) => {
    const directory = join(targetDirectory, targetName)
    if (!existsSync(directory)) {
        await fs.mkdir(directory, { recursive: true });
    }
    const metaPath = join(directory, `${targetName}.txt`);
    let rootCommand = Ffmpeg();
    let metaText = "";
    let totalDuration = 0;
    const backgroundSvg = await readFile(backgroundSvgFile, 'utf8');
    const separatorFilePath = await createSeparatorAudioFile(separatorSeconds, targetDirectory);
    let isAllExists = true;
    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const videoPath = join(directory, `${file.number}.mp4`)
        if (!existsSync(videoPath)) {
            const localCommand = Ffmpeg();
            const backgroundImagePath = join(directory, `${file.number}.png`)
            const backgroundImage = await createBackgroundImage(file.number, backgroundImagePath, backgroundFile, backgroundSvg);
            localCommand.input(backgroundImage)
                .loop()
                .input(file.path)
                .input(backgroundImagePath)
                .videoCodec('libx264')
                .audioCodec('aac')
                .size(`720x480`)
                .format('mp4')
                .outputOptions('-shortest')
            await saveToFile(localCommand, videoPath);
            isAllExists = false;
        }
        rootCommand
            .input(videoPath);
        const durationSeconds = await getDuration(file.path);
        const startTime = formatDuration(totalDuration);
        metaText += `${startTime} Розділ ${file.number}\n`;
        totalDuration += durationSeconds;
        totalDuration += separatorSeconds;
    }
    const targetPath = join(directory, `${targetName}.mp4`);
    if (existsSync(targetPath) && isAllExists) {
        return
    }
    await mergeToFile(rootCommand, targetPath, targetDirectory);
    await fs.writeFile(metaPath, metaText, 'utf-8');
}

const getFileGroups = async (sourceDirectory: string, start: number, end: number) => {
    const format = ".mp3";
    const groupByCount = 10;
    const files = (await fs.readdir(sourceDirectory, { withFileTypes: true, recursive: true }))
        .filter(x => x.isFile())
        .map(x => {
            const number = Number.parseFloat(x.name.replace(format, ""));
            const group = Math.floor(number / groupByCount);
            return {
                name: x.name,
                number: number,
                group: group,
                path: join(x.parentPath, x.name)
            }
        })
        .filter(x => x.number >= start && x.number <= end)
        .sort((x1, x2) => x1.number - x2.number)
    return Object.groupBy(files, (file) => file.group);
}

const main = async () => {
    const options = commandLineArgs(optionDefinitions)
    const start = options.start;
    const end = options.end;
    const sourceDirectory = options.source;
    const targetDirectory = options.target;
    const separatorSeconds = options.separatorSeconds;
    const backgroundFile = options.background;
    const backgroundSvgFile = options.backgroundSvg;
    const requiredArgs = [end, sourceDirectory, targetDirectory, backgroundFile, backgroundSvgFile];
    requiredArgs.forEach((requiredArg, i) => {
        if (requiredArg) {
            console.log(requiredArg);
            return;
        }
        throw new Error(`param ${i} not found`);
    })
    const fileGroups = await getFileGroups(sourceDirectory, start, end);
    for (var fileGroupKey in fileGroups) {
        const fileGroup = fileGroups[fileGroupKey] || [];
        const chapterNumbers = fileGroup.map(x => x.number);
        const startChapter = Math.min(...chapterNumbers);
        const endChapter = Math.max(...chapterNumbers);
        const outFileName = `${Math.trunc(startChapter)}-${Math.trunc(endChapter)}`;
        await joinAudios(fileGroup, outFileName, targetDirectory, backgroundFile, backgroundSvgFile, separatorSeconds);
    }
}

main()