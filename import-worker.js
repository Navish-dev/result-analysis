self.onmessage = async ({data: {file}}) => {
  try {
    if (/\.xlsx$/i.test(file.name)) {
      self.postMessage({sheet: await Readers.readSheet(file, 1)});
      return;
    }
    const parsed = Readers.csv.parse(await file.text(), {
      skipEmptyLines: "greedy", delimitersToGuess: [",", ";", "\t"],
    });
    if (parsed.errors.some(error => error.type === "Quotes")) {
      return self.postMessage({error: "The CSV has mismatched quotes. Check the file and try again."});
    }
    if (parsed.data.some(row => row.length > parsed.data[0].length)) {
      return self.postMessage({error: "A CSV row has more values than the header. Check the column separators."});
    }
    self.postMessage({sheet: parsed.data});
  } catch {
    self.postMessage({error: "Couldn’t read this file. Use a UTF-8 CSV or an unprotected .xlsx workbook."});
  }
};
