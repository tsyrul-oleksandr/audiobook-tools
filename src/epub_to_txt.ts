import { EPub } from "epub";
import * as fs from "fs"
import * as path from "path"
import { htmlToText } from "html-to-text"
import commandLineArgs from 'command-line-args';

const optionDefinitions = [
  { name: 'source', type: String },
  { name: 'target', type: String }
]

const validateChapterContentCustomAction = (contentText: string) => {
    return contentText;
}

const removeExtraChars = (contentText: string) => {
    return contentText.replace(/[^\p{L}\p{N}\s.,?!:;'"“”‘’()\[\]—-]/gu, "");
}

const removeExtraLines = (contentText: string) => {
    const contentLines = contentText.split("\n").map(x => x.trim());
    let validContent = "";
    contentLines.forEach(contentLine => {
        if (contentLine == "") {
            if (!validContent.endsWith("\n")) {
                validContent += "\n";
            }
        } else {
            validContent += " " + contentLine;
        }
    })
    return validContent;
}

const validateChapterContent = (content: string) => {
    content = htmlToText(content);
    content = removeExtraLines(content);
    content = removeExtraChars(content);
    return content;
}

const getChapterNumberFromContent = (content: string) => {
    const match = content.match(/\d+(?:\.\d+)?/);
    if (!match) {
        return null;
    }
    return parseFloat(match[0]);
}

const convertChapter = async (doc: EPub, index: number, outputPath: string) => {
    const chapter = doc.flow[index];
    let content = await doc.getChapter(chapter.id);
    content = validateChapterContent(content);
    content = chapterContentCustomAction(content);
    const number = getChapterNumberFromContent(content);
    const fileName = `${number}.txt`;
    const filePath = path.join(outputPath, fileName);
    await fs.promises.writeFile(filePath, content, 'utf-8');
    console.log(fileName)
}

const convertChapters = async (doc: EPub, outputPath: string) => {
    for (let i = 0; i < doc.flow.length; i++) {
        await convertChapter(doc, i, outputPath);
    }
}

const main = async () => {
    const options = commandLineArgs(optionDefinitions);
    const source = options.source;
    if (!source) {
        throw new Error("Parameter 'source' is not specified");
    }
    const target = options.target;
    if (!target) {
        throw new Error("Parameter 'target' is not specified");
    }
    console.log(`run ${source} ${target}`)
    const doc = new EPub(source);
    await doc.parse();
    await convertChapters(doc, target);
}

main();
