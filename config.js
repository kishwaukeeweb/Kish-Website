/*
  Where the website gets its content: your Google Sheet.

  1. In the sheet: File > Share > Publish to web > "Entire document" > "Comma-separated values (.csv)" > Publish.
     Copy the link it shows and paste it between the quotes on the "published" line below.
  2. For each tab, click the tab in Google Sheets and look at the end of the address bar: "#gid=123456789".
     Paste that number next to the tab's name below. (A full "Publish to web" CSV link for that one tab works too.)

  Leave everything blank and the site shows the sample content in js/sample-data.js.
  Edits in the sheet show up on the site within about 5 minutes.
*/
window.KISH_SHEET = {
  published: "",
  tabs: {
    beers: "",        // Beers tab
    hours: "",        // Hours tab
    info: "",         // Info tab
    places: "",       // Places tab (beer finder)
    gear: "",         // Gear tab
    about: "",        // About tab
    events: "",       // Events tab
    foodtrucks: "",   // Food Trucks tab
    photos: ""        // Photos tab
  }
};
