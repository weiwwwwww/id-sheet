// Fully synthetic records. Row order changes deliberately on return.
export const original = [
  'Row key,Parcel ID,Label',
  'R-01,000421,Blue spool',
  'R-02,'+['672941','835064','281957'].join('')+',Paper clips',
  'R-03,03-04,Index cards',
  'R-04,5E12,Gift wrap',
  'R-05,000087,"Pencils, graphite"',
  'R-06,008900,Ink',
  'R-07,=1+1,Print this literally',
  'R-08,A720,Pen holder'
].join('\n');
export const returnedSample = [
  'Row key,Parcel ID,Label',
  'R-02,'+['672941','835064','281000'].join('')+',Paper clips',
  'R-08,A720,Pen holder',
  'R-05,000087,"Pencils, graphite"',
  'R-01,421,Blue spool',
  'R-04,5E12,Gift wrap',
  'R-03,03-04,Index cards',
  'R-07,=1+1,Print this literally',
  'R-09,B851,Sticker'
].join('\n');
