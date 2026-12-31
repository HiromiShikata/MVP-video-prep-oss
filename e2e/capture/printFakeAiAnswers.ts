import { fakeAiAnswersOf, readCaptureContent } from "./captureContent";

// Prints the fake AI answers of the content directory given as the argument.
const directory = process.argv[2];
if (directory === undefined) {
	throw new Error("usage: printFakeAiAnswers.ts <content directory>");
}
process.stdout.write(fakeAiAnswersOf(readCaptureContent(directory)));
