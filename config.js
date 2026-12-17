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
  published: "https://docs.google.com/spreadsheets/d/e/2PACX-1vQp5tdcG7aifu9bbAtEgX299eUb_w66XHCqxAaSPPu1RptSU2aHLsFL7GwtO3ZTmA/pub?output=csv",
  tabs: {
    beers: "45399512",        // Beers tab
    hours: "1710395393",        // Hours tab
    info: "1439267209",         // Info tab
    places: "1629110576",       // Places tab (beer finder)
    gear: "725810075",         // Gear tab
    about: "1108746095",        // About tab
    events: "1926348080",       // Events tab
    foodtrucks: "1652226821",   // Food Trucks tab
    photos: "829365780",       // Photos tab
    sections: "962706647"              // Sections tab (optional: turns parts of the home page on and off)
  }
};
