import { fakeAiAnswersOf, readCaptureContent } from "./captureContent";

const directory = process.argv[2];
if (directory === undefined) {
	throw new Error("usage: printFakeAiAnswers.ts <content directory>");
}
process.stdout.write(fakeAiAnswersOf(readCaptureContent(directory)));
