# CSV Data Cleaning Studio

A React and TypeScript tool that profiles, cleans, and transforms CSV files in a browser. The built-in café sales dataset is synthetic.

## Run locally

Use Node.js 22.13 or newer.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the local URL Vite prints. Use `npm.cmd test` for the data engine tests and `npm.cmd run build` for a production build.

## Try the café workflow

1. Load the café demo and inspect the row counts and column profile.
2. Enable duplicate and blank row removal, then apply cleaning. The demo goes from 12 data rows to 10.
3. Select **Calculate with two columns**, leave **Arithmetic** set to **Multiply**, choose `units_sold` and `unit_price`, and name the new column `revenue`. A missing quantity or price leaves revenue blank.
4. In **Group summary**, group by product and choose **Sum** on the revenue column to compare product totals. Missing or nonnumeric values are excluded and counted separately.
5. Compare the working copy with the original, open the audit log, and export the result.

Uploads are UTF-8 CSV or TSV files with a header row and a consistent column count, up to 5 MB, 25,000 rows, and 100 columns. The extension selects the delimiter: commas for .csv and tabs for .tsv. Quoted fields can contain delimiters and escaped quotes. Use the **Format** selector to export the cleaned data as CSV or TSV. Summary, profile, cross-tab, and audit downloads remain CSV files. Cleaning and transforms run on a working copy in browser memory. Refreshing clears the session. No server receives the file.

Spreadsheet-safe export is on by default. It prefixes formula-like text with an apostrophe to keep it as text when opened in spreadsheet software. Turn it off only if you need the exact working cell values for another tool.

Undo and redo restore both the working data and its audit log. The studio keeps the last 10 changes in memory, including a reset to the original data. Loading another file starts a fresh history.
Use **Filter rows** to keep a subset of the working copy before summarizing or exporting it. Text comparisons ignore case and surrounding whitespace. Numeric filters exclude blanks and values that are not plain numbers.
Use **Download report** in Group Summary to save a text snapshot of the working copy's quality counts, audit log, and all results for the selected grouping and calculation. The cleaned CSV remains a separate download.
**Fill blank cells** replaces blanks in one column with a value you provide, such as `Unknown` for the café demo's missing payment method. **Standardize text case** converts a column to lowercase or uppercase so capitalization variants can group together. Existing nonblank values are preserved when filling blanks.
**Normalize dates** converts a selected column to YYYY-MM-DD. Choose the exact source layout before applying. Blank cells stay blank, and any invalid nonblank date cancels the operation so you can correct the input or choose another format.
Use **Sort rows** to reorder the working copy before exporting. Choose text or numbers and an ascending or descending direction. Blanks stay last, ties keep their prior order, and numeric sorting stops if it encounters a nonblank value that is not a plain number.
Use **Split column** to create two new fields from a combined value. The studio splits at the first exact separator and trims the new values. If the separator is absent, the first new field contains the value and the second stays blank. The source column stays in the working copy.
Use **Combine columns** to make one new field from two existing fields. Enter an optional separator such as ` / `. The studio trims each part, joins the nonblank parts, and keeps both source columns.
Use **Deduplicate by column** when a field such as an order ID should identify one row. Choose whether to keep its first or last occurrence in the working copy. Matches ignore surrounding spaces and respect capitalization. Rows with blank keys are retained. For duplicates across all fields, use **Remove duplicate rows** in Cleaning rules.
Group Summary supports row count, sum, average, minimum, maximum, and median. The median is the middle numeric value, or the mean of the two middle values for an even-sized group. Groups without numeric values show **Unavailable** for numeric calculations. The downloaded report uses the selected calculation.
Use **Export summary CSV** to download all grouped results for the selected calculation, including groups beyond the first ten shown on screen. Unavailable results export as blank cells. The **Spreadsheet-safe** setting applies to both CSV exports.
Use **Find and replace** to update whole matching cells or replace every occurrence of literal text within cells in one column. Matching is case-sensitive. Leave the replacement blank to remove matching text.
The quality cards show the working counts for rows, columns, empty cells, and exact duplicates, alongside the original values and the difference. Undo updates the working counts against the same source file.
**Calculate with two columns** supports multiplication, addition, subtraction, and division. The first selected column is the left operand. A blank operand leaves the result blank. Invalid numbers, division by zero, or values outside the supported range stop the calculation and identify the row to review.
Open **Cross-tab counts** to compare two categories, such as product and payment method. Each table cell counts matching rows in the working copy. Blank values have their own category. The preview shows up to 30 row categories and 12 column categories, prioritized by frequency.
**Export cross-tab CSV** includes all observed category pairs as three columns: row category, column category, and count. The file includes categories beyond the preview and leaves blank categories as empty cells. Unobserved pairs are omitted. The Spreadsheet-safe setting applies to this export.
The column profile and analysis report show **distinct** nonblank values and how many values **appear once**. These checks ignore surrounding spaces and respect capitalization. Use them to spot repeated categories or check whether an identifier is unique.
To import a file, select **Upload CSV or TSV** or drop a single file onto the upload area. Both methods use the same format and size checks.
Use **Search rows** to find text across all columns or use **Search in** to choose one column in the selected preview. Search ignores case and preserves row numbers from the selected view. It changes only what the preview displays, so summaries and downloads still use the full working copy.
Set **Rows per page** to 8, 25, or 50 in the data preview. Changing the page size keeps the first previously displayed result on the new page. It applies to either preview and works with search.
When the preview has more than one page, enter a page number and select **Go** to jump directly to it. The page count follows the current search and rows-per-page setting.
Open **Column profile** and select **Export column profile CSV** to save quality metrics for each column in the selected Original or Working copy preview. Preview searches do not change the exported profile, and the Spreadsheet-safe setting applies.
Open **Audit log** and select **Export audit log CSV** to save the steps applied to the current working copy and their affected counts. Undo removes the reverted step from the export, and redo restores it.
Use **Move column** to place a field at a new position in the working copy. Its values move with its header, and the exported CSV follows the new order.
Use **Duplicate column** to keep an exact copy before editing a field. Enter a new column name and the studio appends the copy, including blanks and surrounding spaces.