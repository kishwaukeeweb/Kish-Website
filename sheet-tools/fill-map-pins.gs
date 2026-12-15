/**
 * Kishwaukee Google Sheet helper: fills in the lat and lon columns on the Places tab
 * so every bar, restaurant and store gets a pin on the beer finder map.
 *
 * Install once: in the Google Sheet, Extensions > Apps Script, paste this whole file, click Save,
 * then reload the sheet. A "Kishwaukee" menu appears. Use Kishwaukee > Fill in map pins
 * after adding new places. It only fills rows where lat or lon is blank, so you can run it any time.
 * (Google asks for permission the first time; it only reads and writes this sheet.)
 */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Kishwaukee').addItem('Fill in map pins', 'fillMapPins').addToUi();
}

function fillMapPins() {
  var sheet = SpreadsheetApp.getActive().getSheetByName('Places');
  if (!sheet) { SpreadsheetApp.getUi().alert('There is no tab named "Places".'); return; }
  var values = sheet.getDataRange().getValues();
  var head = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
  var col = function (name) { return head.indexOf(name); };
  var c = { address: col('address'), city: col('city'), state: col('state'), zip: col('zip'), lat: col('lat'), lon: col('lon') };
  if (c.address < 0 || c.lat < 0 || c.lon < 0) { SpreadsheetApp.getUi().alert('The Places tab needs address, lat and lon columns.'); return; }
  var geocoder = Maps.newGeocoder().setRegion('us');
  var filled = 0, missed = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    if (!row[c.address] || (row[c.lat] !== '' && row[c.lon] !== '')) continue;
    var addr = [row[c.address], row[c.city], row[c.state], row[c.zip]].filter(String).join(', ');
    var res = geocoder.geocode(addr);
    if (res.status === 'OK' && res.results.length) {
      var loc = res.results[0].geometry.location;
      sheet.getRange(r + 1, c.lat + 1).setValue(Math.round(loc.lat * 1e6) / 1e6);
      sheet.getRange(r + 1, c.lon + 1).setValue(Math.round(loc.lng * 1e6) / 1e6);
      filled++;
    } else {
      missed.push('Row ' + (r + 1) + ': ' + addr);
    }
    Utilities.sleep(200);
  }
  SpreadsheetApp.getActive().toast('Filled ' + filled + ' map pin' + (filled === 1 ? '' : 's') + '.' +
    (missed.length ? ' Could not find: ' + missed.join('; ') : ''), 'Kishwaukee', 10);
}
