/**
 * Kishwaukee Google Sheet helper: fills in the location column ("lat, lon") on the Places tab
 * (or separate lat and lon columns, if the tab still has those)
 * so every bar, restaurant and store gets a pin on the beer finder map.
 *
 * Install once: in the Google Sheet, Extensions > Apps Script, paste this whole file, click Save,
 * then reload the sheet. A "Kishwaukee" menu appears. Use Kishwaukee > Fill in map pins
 * after adding new places. It only fills rows whose location is blank, so you can run it any time.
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
  var c = { address: col('address'), city: col('city'), state: col('state'), zip: col('zip'), lat: col('lat'), lon: col('lon'), loc: col('location') };
  var split = c.loc < 0 && c.lat >= 0 && c.lon >= 0;
  if (c.address < 0 || (c.loc < 0 && !split)) { SpreadsheetApp.getUi().alert('The Places tab needs an address column and a location column.'); return; }
  var geocoder = Maps.newGeocoder().setRegion('us');
  var filled = 0, missed = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    if (!row[c.address] || (split ? (row[c.lat] !== '' && row[c.lon] !== '') : row[c.loc] !== '')) continue;
    var addr = [row[c.address], c.city >= 0 ? row[c.city] : '', c.state >= 0 ? row[c.state] : '', c.zip >= 0 ? row[c.zip] : ''].filter(String).join(', ');
    var res = geocoder.geocode(addr);
    if (res.status === 'OK' && res.results.length) {
      var loc = res.results[0].geometry.location;
      var la = Math.round(loc.lat * 1e6) / 1e6, lo = Math.round(loc.lng * 1e6) / 1e6;
      if (split) {
        sheet.getRange(r + 1, c.lat + 1).setValue(la);
        sheet.getRange(r + 1, c.lon + 1).setValue(lo);
      } else {
        sheet.getRange(r + 1, c.loc + 1).setValue(la + ', ' + lo);
      }
      filled++;
    } else {
      missed.push('Row ' + (r + 1) + ': ' + addr);
    }
    Utilities.sleep(200);
  }
  SpreadsheetApp.getActive().toast('Filled ' + filled + ' map pin' + (filled === 1 ? '' : 's') + '.' +
    (missed.length ? ' Could not find: ' + missed.join('; ') : ''), 'Kishwaukee', 10);
}
