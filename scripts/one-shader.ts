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
  // The lamps' own lists (each lamp's place, colour and reach, a number at a time) likewise: some fifty numbers compared at every paint.
  [
    '\t\tthis.id = id;\n\n\t\tthis.seq = [];\n\t\tthis.map = {};\n\n\t}\n\n\tsetValue( gl, value, textures ) {\n',
    '\t\tthis.id = id;\n\n\t\tthis.seq = [];\n\t\tthis.map = {};\n\t\tthis.numbers = true;\n\t\tthis.sent = null;\n\t\tthis.sentIn = - 1;\n\n\t}\n\n\tsetValue( gl, value, textures ) {\n',
  ],
  // A picture is looked up in two tables, and its version compared, each time a paint has it: what the last look said is
  // kept on it for the rest of the drawing (the sun's three maps, the sky's light and the weather's are in every paint).
  [
    '\tfunction setTexture2D( texture, slot ) {\n\n',
    '\tfunction setTexture2D( texture, slot ) {\n\n\t\tif ( texture._boundIn === _listTurn && texture._boundAt === texture.version && texture._boundBy === state ) {\n\n\t\t\tstate.bindTexture( _gl.TEXTURE_2D, texture._boundTo, _gl.TEXTURE0 + slot );\n\t\t\treturn;\n\n\t\t}\n\n',
  ],
  [
    '\t\tstate.bindTexture( _gl.TEXTURE_2D, textureProperties.__webglTexture, _gl.TEXTURE0 + slot );\n\n\t}\n\n\tfunction setTexture2DArray(',
    '\t\ttexture._boundIn = texture.isVideoTexture || textureProperties.__webglTexture === undefined ? - 1 : _listTurn;\n\t\ttexture._boundAt = texture.version;\n\t\ttexture._boundBy = state;\n\t\ttexture._boundTo = textureProperties.__webglTexture;\n\n\t\tstate.bindTexture( _gl.TEXTURE_2D, textureProperties.__webglTexture, _gl.TEXTURE0 + slot );\n\n\t}\n\n\tfunction setTexture2DArray(',
  ],
  ['\tfunction deallocateTexture( texture ) {\n\n', '\tfunction deallocateTexture( texture ) {\n\n\t\ttexture._boundIn = - 1;\n\n'],
  // Each of a shader's pictures has one place on the card, by its name, the same in every shader (2026-12-27). three hands
  // the places out afresh from the first at every change of paint, so that the sky's light, the weather and the lights'
  // table were put in place again for each, and one picture that says how rough, how metal and how shaded a thing is was
  // put in three: 2,300 of the 5,500 things said to the card for a frame of the village. The card has thirty-two places and
  // a paint may use sixteen: these are the upper sixteen. (The sun's maps, and a body's bones, which change with no change
  // of paint, have the lower ones as before.)
  [
    '\tstatic upload( gl, seq, values, textures ) {\n\n\t\tfor ( let i = 0, n = seq.length; i !== n; ++ i ) {\n',
    `	static upload( gl, seq, values, textures, steady ) {

		_placing = ++ _placeTurn;

		if ( steady === true ) {

			const held = seq.held;

			for ( let i = 0, n = seq.length; i !== n; ++ i ) {

				const v = held[ i ];

				if ( v.needsUpdate === false ) continue;

				const u = seq[ i ], x = v.value;

				if ( u.toldIn === _listTurn && u.told === x ) continue;

				if ( u.isPicture !== true ) {

					u.toldIn = _listTurn;
					u.told = x;

				}

				u.setValue( gl, x, textures );

			}

			_placing = 0;
			return;

		}

		for ( let i = 0, n = seq.length; i !== n; ++ i ) {

			seq[ i ].toldIn = - 1;

`,
  ],
  // (What a shader has been told in this drawing it is not told again: of the hundred things a paint says, six in ten are
  // the hour's, the weather's, the lamps' and the sun's, the same for all of them, and each was looked up by its name and
  // laid beside what was last said for every change of paint, some three hundred a frame. Not where a paint changes them
  // itself from one thing to the next.)
  [
    'WebGLUniforms.upload( _gl, getUniformList( materialProperties ), m_uniforms, textures );\n\n\t\t\t}\n\n\t\t\tif ( material.isShaderMaterial && material.uniformsNeedUpdate',
    'WebGLUniforms.upload( _gl, getUniformList( materialProperties ), m_uniforms, textures, material.isShaderMaterial !== true && material.uniformsNeedUpdate !== true && Object.prototype.hasOwnProperty.call( material, \'onBeforeRender\' ) === false );\n\n\t\t\t}\n\n\t\t\tif ( material.isShaderMaterial && material.uniformsNeedUpdate',
  ],
  ['\t\t\tif ( u.id in values ) r.push( u );\n\n\t\t}\n\n\t\treturn r;', '\t\t\tif ( u.id in values ) r.push( u );\n\n\t\t}\n\n\t\tr.held = r.map( ( u ) => values[ u.id ] );\n\t\tfor ( const u of r ) u.isPicture ??= holdsPicture( u );\n\n\t\treturn r;'],
  [
    'let _listTurn = 0;\n',
    `let _listTurn = 0;

const isPictureKind = ( t ) => ( t >= 0x8b5d && t <= 0x8b64 ) || t === 0x8d66 || ( t >= 0x8dc0 && t <= 0x8dc5 ) || ( t >= 0x8dc9 && t <= 0x8dd8 );
const holdsPicture = ( u ) => u.seq !== undefined ? u.seq.some( holdsPicture ) : isPictureKind( u.type );
`,
  ],
  // Whether a shape's lists are the ones its place on the card was laid out with was asked name by name before every draw.
  // Every change of a list goes through the shape (`_lists` goes on: src/core/renderer.ts), so the count is asked instead.
  [
    '\t\tupdateBuffers = needsUpdate( object, geometry, program, index );\n\n\t\tif ( updateBuffers ) saveCache( object, geometry, program, index );\n',
    `		if ( state.laid === geometry._lists && state.laid !== undefined && state.laidIndex === index && state.laidMatrix === object.instanceMatrix && state.laidColor === object.instanceColor && forceUpdate === false ) {

			if ( index !== null && index.version !== state.laidVersion ) {

				attributes.update( index, gl.ELEMENT_ARRAY_BUFFER );
				state.laidVersion = index.version;

			}

			return;

		}

		state.laid = geometry._lists;
		state.laidIndex = index;
		state.laidMatrix = object.instanceMatrix;
		state.laidColor = object.instanceColor;
		state.laidVersion = index !== null ? index.version : 0;

		updateBuffers = needsUpdate( object, geometry, program, index );

		if ( updateBuffers ) saveCache( object, geometry, program, index );
`,
  ],
  ['\t\tif ( u !== undefined ) u.setValue( gl, value, textures );\n', '\t\tif ( u !== undefined ) {\n\n\t\t\tu.toldIn = - 1;\n\t\t\tu.setValue( gl, value, textures );\n\n\t\t}\n'],
  ['\t\t}\n\n\t}\n\n\tstatic seqWithValue( seq, values ) {\n', '\t\t}\n\n\t\t_placing = 0;\n\n\t}\n\n\tstatic seqWithValue( seq, values ) {\n'],
  ['\t\t// Sort uniforms to prioritize shadow samplers first', '\t\tplacePictures( gl, this.seq );\n\n\t\t// Sort uniforms to prioritize shadow samplers first'],
  [
    'function setValueT1( gl, v, textures ) {\n\n\tconst cache = this.cache;\n\tconst unit = textures.allocateTextureUnit();\n',
    `let _placing = 0, _placeTurn = 0, _placesTo = 0, _placeNext = 19;
const _places = new Map( [ [ 'map', 16 ], [ 'normalMap', 17 ], [ 'roughnessMap', 18 ] ] );

function placePictures( gl, seq ) {

	if ( _placesTo === 0 ) _placesTo = Math.min( 32, gl.getParameter( gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS ) );

	const own = seq.filter( ( u ) => u.type === gl.SAMPLER_2D && u.setValue === setValueT1 && /^(bone|batching)/.test( u.id ) === false ), taken = new Set();

	for ( const u of own ) {

		const at = _places.get( u.id );
		if ( at !== undefined && at < _placesTo && ! taken.has( at ) ) taken.add( u.place = at );

	}

	for ( const u of own ) {

		if ( u.place !== undefined ) continue;

		for ( let k = 16; k < _placesTo; k ++ ) {

			const at = 16 + ( _placeNext - 16 + k - 16 ) % ( _placesTo - 16 );
			if ( taken.has( at ) ) continue;
			taken.add( u.place = at );
			if ( ! _places.has( u.id ) ) {

				_places.set( u.id, at );
				_placeNext = at + 1;

			}
			break;

		}

	}

}

function setValueT1( gl, v, textures ) {

	const cache = this.cache;
	let unit;

	if ( _placing !== 0 && this.place !== undefined ) {

		// (one picture under two names has the first one's place)
		if ( v && v._placedIn === _placing ) unit = v._placedAt;
		else {

			unit = this.place;

			if ( v ) {

				v._placedIn = _placing;
				v._placedAt = unit;

			}

		}

	} else unit = textures.allocateTextureUnit();
`,
  ],
  // (and how a picture is laid is worked out, a sine and a cosine, at every paint that has it: once a drawing)
  [
    '\t\tif ( map.matrixAutoUpdate === true ) {\n\n\t\t\tmap.updateMatrix();\n\n\t\t}\n\n\t\tuniform.value.copy( map.matrix );\n',
    '\t\tif ( map.matrixAutoUpdate === true && map._laidIn !== _listTurn ) {\n\n\t\t\tmap._laidIn = _listTurn;\n\t\t\tmap.updateMatrix();\n\n\t\t}\n\n\t\tuniform.value.copy( map.matrix );\n',
  ],
  // Whether a shape's lists have been looked over in this frame is said on the shape, not in a table asked a thousand times a frame.
  [
    '\t\tconst geometry = object.geometry;\n\t\tconst buffergeometry = geometries.get( object, geometry );\n\n\t\t// Update once per frame\n\n\t\tif ( updateMap.get( buffergeometry ) !== frame ) {\n\n\t\t\tgeometries.update( buffergeometry );\n\n\t\t\tupdateMap.set( buffergeometry, frame );\n\n\t\t}\n',
    '\t\tconst buffergeometry = object.geometry;\n\n\t\t// Update once per frame\n\n\t\tif ( buffergeometry._seenIn !== frame || buffergeometry._seenBy !== info ) {\n\n\t\t\tgeometries.get( object, buffergeometry );\n\t\t\tgeometries.update( buffergeometry );\n\n\t\t\tbuffergeometry._seenIn = frame;\n\t\t\tbuffergeometry._seenBy = info;\n\n\t\t}\n',
  ],
  [
    '\t\t\tif ( object.hasEventListener( \'dispose\', onInstancedMeshDispose ) === false ) {\n\n\t\t\t\tobject.addEventListener( \'dispose\', onInstancedMeshDispose );\n\n\t\t\t}\n\n\t\t\tif ( updateMap.get( object ) !== frame ) {\n',
    '\t\t\tif ( object._seenIn !== frame || object._seenBy !== info ) {\n\n\t\t\t\tif ( object.hasEventListener( \'dispose\', onInstancedMeshDispose ) === false ) object.addEventListener( \'dispose\', onInstancedMeshDispose );\n',
  ],
  ['\t\t\t\tupdateMap.set( object, frame );\n', '\t\t\t\tobject._seenIn = frame;\n\t\t\t\tobject._seenBy = info;\n'],
  // A list with nothing in it (marks on the ground, spent cases, sparks) draws nothing, and had its paint and its pictures
  // laid out for it all the same, some twenty a frame. Only until its shader has been drawn with: the first time is what has it made.
  [
    '\t\t\tconst frontFaceCW = ( object.isMesh && object.matrixWorld.determinantAffine() < 0 );\n',
    '\t\t\tif ( ( object.isInstancedMesh === true && object.count === 0 ) || ( geometry.isInstancedBufferGeometry === true && geometry.instanceCount === 0 ) ) {\n\n\t\t\t\tconst known = properties.get( material ).currentProgram;\n\n\t\t\t\tif ( known !== undefined && known.used === true ) return;\n\n\t\t\t}\n\n\t\t\tconst frontFaceCW = ( object.isMesh && object.matrixWorld.determinantAffine() < 0 );\n',
  ],
  // In the sun's maps thing after thing is drawn with the one paint that has nothing on it: only its place is then said, and not all else gone through again.
  [
    '\t\tfunction setProgram( camera, scene, geometry, material, object ) {\n\n',
    `		let _plainProgram = null, _plainVersion = - 1;

		function setProgram( camera, scene, geometry, material, object ) {

			const plain = material.isMeshDepthMaterial === true && object.isInstancedMesh === true && object.instanceColor === null && object.morphTexture === null && material.map === null && material.alphaMap === null && material.displacementMap === null;

			if ( plain && _plainProgram !== null && material.id === _currentMaterialId && camera === _currentCamera && material.version === _plainVersion ) {

				const its = _plainProgram.getUniforms();

				its.setValue( _gl, 'modelViewMatrix', object.modelViewMatrix );
				its.setValue( _gl, 'modelMatrix', object.matrixWorld );

				return _plainProgram;

			}

			_plainProgram = null;

`,
  ],
  [
    '\t\t\treturn program;\n\n\t\t}\n\n\t\t// If uniforms are marked as clean',
    '\t\t\tif ( plain ) {\n\n\t\t\t\t_plainProgram = program;\n\t\t\t\t_plainVersion = material.version;\n\n\t\t\t}\n\n\t\t\treturn program;\n\n\t\t}\n\n\t\t// If uniforms are marked as clean',
  ],
  // A thing may be drawn as several runs of its shape's list of triangles at one go (`runs`: src/world/terrain.ts), with the
  // shader it has as one thing. (three's own BatchedMesh needs another shader, and a picture of places, for as much.)
  [
    '\t\t\t} else if ( object.isInstancedMesh ) {\n\n\t\t\t\trenderer.renderInstances( drawStart, drawCount, object.count );\n',
    "\t\t\t} else if ( object.runs !== undefined ) {\n\n\t\t\t\tconst { starts, counts, n } = object.runs;\n\n\t\t\t\tif ( extensions.get( 'WEBGL_multi_draw' ) ) renderer.renderMultiDraw( starts, counts, n );\n\t\t\t\telse for ( let i = 0; i < n; i ++ ) renderer.render( starts[ i ] / attributes.get( index ).bytesPerElement, counts[ i ] );\n\n\t\t\t} else if ( object.isInstancedMesh ) {\n\n\t\t\t\trenderer.renderInstances( drawStart, drawCount, object.count );\n",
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
    name: 'three-as-the-game-needs-it-11',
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
