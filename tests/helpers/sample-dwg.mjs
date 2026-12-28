/** The invented sample flat as a DWG file, made with the same library that reads it. */
import { ACadVersion, DwgWriter, DxfReader, DxfReaderConfiguration } from '@node-projects/acad-ts';
import { sampleDxf } from './sample-dxf.mjs';

export function sampleDwg(plan, options, version = 'AC1032') {
  // The sample DXF has no style tables, so the library adds its own.
  const document = DxfReader.readFromStreamWithConfig(sampleDxf(plan, options), Object.assign(new DxfReaderConfiguration(), { createDefaults: true }));
  document.header.version = ACadVersion[version];
  return DwgWriter.writeToBuffer(document);
}
