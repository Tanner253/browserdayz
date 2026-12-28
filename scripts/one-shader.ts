import type { Plugin } from 'vite';

const THREE_FILE = /[\\/]three[\\/]build[\\/]three\.module\.js/;

/** what is written otherwise in three's own file: [as three has it, as it is here] */
const CHANGES: [string, string][] = [
  // A thing that shows its front faces only is drawn by the same shader as one that shows both. three writes the two
  // apart: the second turns a back face's normal to the eye (`gl_FrontFacing`), which for the first is never asked for,
  // as no back face of it is drawn. So the picture is the same, and a shader is made once where it was made twice: 45 of
  // the start's 350 (2026-12-27; what is made at the start is what the loading screen waits longest for).
  ['doubleSided: material.side === DoubleSide,', 'doubleSided: material.side !== BackSide,'],
  // Before a thing is drawn the game is asked whether its shader may be drawn with yet (`mayDraw`, src/core/shaders.ts).
  // three draws with a shader the card is still making by standing still until it is made.
  [
    'const p_uniforms = program.getUniforms(),\n\t\t\t\tm_uniforms = materialProperties.uniforms;',
    'if ( _this.mayDraw !== undefined && program.used !== true && _this.mayDraw( program, scene ) === false ) return null;\n\n\t\t\tconst p_uniforms = program.getUniforms(),\n\t\t\t\tm_uniforms = materialProperties.uniforms;',
  ],
  ['const program = setProgram( camera, scene, geometry, material, object );', 'const program = setProgram( camera, scene, geometry, material, object );\n\n\t\t\tif ( program === null ) return;'],
  // The world is gone through once for what throws a shadow, and each of the sun's maps then draws from that list. three
  // goes through the whole of it again for every map, two thousand things for three hundred (2026-12-27: the longest of
  // its own functions in a frame of the village). The same things, in the same order.
  ['\t\tconst typeChanged = _previousType !== this.type;\n', '\t\tconst typeChanged = _previousType !== this.type;\n\t\tlet casters = null;\n'],
  ['\t\t\t\trenderObject( scene, camera, shadowCamera, light, this.type );\n', '\t\t\t\tif ( casters === null ) gatherCasters( scene, camera, this.type, casters = [] );\n\n\t\t\t\tfor ( let k = 0; k < casters.length; k ++ ) renderObject( casters[ k ], camera, shadowCamera, light, this.type );\n'],
  [
    '\tfunction renderObject( object, camera, shadowCamera, light, type ) {\n\n\t\tif ( object.visible === false ) return;\n\n\t\tconst visible = object.layers.test( camera.layers );\n\n\t\tif ( visible && ( object.isMesh || object.isLine || object.isPoints ) ) {\n',
    '\tfunction gatherCasters( object, camera, type, into ) {\n\n\t\tif ( object.visible === false ) return;\n\n\t\tif ( ( object.castShadow || ( object.receiveShadow && type === VSMShadowMap ) ) && ( object.isMesh || object.isLine || object.isPoints ) && object.layers.test( camera.layers ) ) into.push( object );\n\n\t\tconst children = object.children;\n\n\t\tfor ( let i = 0, l = children.length; i < l; i ++ ) gatherCasters( children[ i ], camera, type, into );\n\n\t}\n\n\tfunction renderObject( object, camera, shadowCamera, light, type ) {\n\n\t\t{\n',
  ],
  ['\t\tconst children = object.children;\n\n\t\tfor ( let i = 0, l = children.length; i < l; i ++ ) {\n\n\t\t\trenderObject( children[ i ], camera, shadowCamera, light, type );\n\n\t\t}\n', ''],
  // Every list of a shape's numbers is asked, every frame it is drawn, whether it has changed since it was sent: looked up
  // in a table each time, some four thousand a frame in the village. What was last sent is kept on the list itself, and
  // the table's own self with it, so that lists sent to another picture, or before the card was lost, are not believed.
  ['\tfunction update( attribute, bufferType ) {\n\n', '\tfunction update( attribute, bufferType ) {\n\n\t\tif ( attribute._sentTo === buffers && attribute._sentAt === attribute.version ) return;\n\n'],
  ['\t\t\tupdateBuffer( data.buffer, attribute, bufferType );\n\n\t\t\tdata.version = attribute.version;\n\n\t\t}\n', '\t\t\tupdateBuffer( data.buffer, attribute, bufferType );\n\n\t\t\tdata.version = attribute.version;\n\n\t\t}\n\n\t\tattribute._sentTo = buffers;\n\t\tattribute._sentAt = attribute.version;\n'],
  ['\t\t\tgl.deleteBuffer( data.buffer );\n\n\t\t\tbuffers.delete( attribute );\n', '\t\t\tgl.deleteBuffer( data.buffer );\n\n\t\t\tbuffers.delete( attribute );\n\n\t\t\tattribute._sentTo = undefined;\n'],
  // A shader's lists of numbers (the sun's three matrices, the lamps) are sent to it again at every change of paint, laid
  // out anew each time, though they are the same for the whole of a drawing: single numbers three compares with what it
  // last sent, lists it does not. Once a drawing now, unless the paint has another list there (`_listTurn` goes on when a
  // drawing begins and when its shadow maps are done; pictures are left alone, as each must take its place in turn).
  // The village's `uniform4fv` 732 a frame -> 141; its time little: 0.2 ms of 5.0 on the sand, turn about, elsewhere too small to tell.
  ['class PureArrayUniform {\n', 'let _listTurn = 0;\n\nclass PureArrayUniform {\n'],
  ['\t\tthis.setValue = getPureArraySetter( activeInfo.type );\n', '\t\tthis.setValue = getPureArraySetter( activeInfo.type );\n\t\tthis.numbers = activeInfo.type < 0x8b5d;\n\t\tthis.sent = null;\n\t\tthis.sentIn = - 1;\n'],
  [
    '\t\t\t\t// note: always updating when .needsUpdate is undefined\n\t\t\t\tu.setValue( gl, v.value, textures );\n',
    '\t\t\t\tif ( u.numbers === true ) {\n\n\t\t\t\t\tif ( u.sentIn === _listTurn && u.sent === v.value ) continue;\n\n\t\t\t\t\tu.sentIn = _listTurn;\n\t\t\t\t\tu.sent = v.value;\n\n\t\t\t\t}\n\n\t\t\t\tu.setValue( gl, v.value, textures );\n',
  ],
  ['\t\t\tshadowMap.render( shadowsArray, scene, camera );\n', '\t\t\t_listTurn ++;\n\n\t\t\tshadowMap.render( shadowsArray, scene, camera );\n\n\t\t\t_listTurn ++;\n'],
];

/**
 * three.js with those lines written otherwise: done to its own file as it is read, for the site as it is built and for
 * the dev page's kept copy alike (kept under this plugin's name: a change here needs a new number in it); and if a new
 * three has one of them written another way the build stops here and says so.
 */
export function oneShaderBothSides(): Plugin {
  return {
    name: 'three-as-the-game-needs-it-5',
    enforce: 'pre',
    transform(code, id) {
      if (!THREE_FILE.test(id)) return null;
      let out = code.replace(/\r\n/g, '\n');
      for (const [was, is] of CHANGES) {
        if (out.split(was).length !== 2) throw new Error(`scripts/one-shader.ts: three has this written another way now, look at it: ${was.slice(0, 80)}`);
        out = out.replace(was, () => is);
      }
      return { code: out, map: null };
    },
  };
}
