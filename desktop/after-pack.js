// Buang compiler shader WebGPU (D3D12) bawaan Electron; game memakai WebGL (ANGLE D3D11).
const fs = require('fs');
const path = require('path');

module.exports = async ({ appOutDir }) => {
  for (const name of ['dxcompiler.dll', 'dxil.dll']) fs.rmSync(path.join(appOutDir, name), { force: true });
};
