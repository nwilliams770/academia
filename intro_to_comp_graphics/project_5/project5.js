// This function takes the translation and two rotation angles (in radians) as input arguments.
// The two rotations are applied around x and y axes.
// It returns the combined 4x4 transformation matrix as an array in column-major order.
// You can use the MatrixMult function defined in project5.html to multiply two 4x4 matrices in the same format.
function GetModelViewMatrix( translationX, translationY, translationZ, rotationX, rotationY )
{
	// Reused from Project 4 (GetModelViewProjection), minus the projection multiply.
	// P5's DrawScene multiplies the projection matrix separately.
	var trans = [
		1, 0, 0, 0,
		0, 1, 0, 0,
		0, 0, 1, 0,
		translationX, translationY, translationZ, 1
	];
	var rotateX = [
		1, 0, 0, 0,
		0, Math.cos(rotationX), Math.sin(rotationX), 0,
		0, -Math.sin(rotationX), Math.cos(rotationX), 0,
		0, 0, 0, 1
	];
	var rotateY = [
		Math.cos(rotationY), 0, -Math.sin(rotationY), 0,
		0, 1, 0, 0,
		Math.sin(rotationY), 0, Math.cos(rotationY), 0,
		0, 0, 0, 1
	];
	var rotate = MatrixMult(rotateX, rotateY);
	var mv = MatrixMult(trans, rotate);
	return mv;
}


var meshVS = `#version 300 es
	in vec3 pos;                  // object-space vertex position
	in vec2 texCoord;             // per-vertex texture coordinate (UV)
	in vec3 normal;               // object-space vertex normal

	uniform mat4 mvp;             // model-view-projection matrix — positions vertices in clip space
	uniform mat4 mv;              // model-view matrix (no projection) — positions vertices in view/camera space
	uniform mat3 nMat;            // normal matrix (inverse-transpose of upper-left 3x3 of mv) — transforms normals to view space
	uniform bool swapYZAxes;      // when true, swap the Y and Z components of position and normal

	out vec2 vTexCoord;           // pass UV to fragment shader for texture lookup
	out vec3 vNormal;             // view-space normal — used in fragment shader for N·L and N·H
	out vec3 vPos;                // view-space position — used in fragment shader to compute view direction V

	void main()
	{
		vTexCoord = texCoord;

		vec3 p = pos;
		vec3 n = normal;
		if (swapYZAxes) {
			p = vec3(pos.x, pos.z, pos.y);
			n = vec3(normal.x, normal.z, normal.y);
		}

		vPos    = (mv * vec4(p, 1.0)).xyz;    // transform position into view space
		vNormal = normalize(nMat * n);         // transform normal into view space and normalize
		gl_Position = mvp * vec4(p, 1.0);      // transform position into clip space for rasterization
	}
`;

var meshFS = `#version 300 es
	precision mediump float;

	in vec2 vTexCoord;            // interpolated UV from vertex shader
	in vec3 vNormal;              // interpolated view-space normal (re-normalize! interpolation can de-normalize it)
	in vec3 vPos;                 // view-space fragment position (needed to compute view direction toward camera)

	out vec4 fragColor;           // final output color for this fragment

	uniform sampler2D textureSampler;  // the loaded texture image
	uniform bool showTex;              // true = use texture as diffuse color Kd; false = Kd is white
	uniform vec3 lightDir;             // light direction in view space (set by the light-direction widget)
	uniform float shininess;           // Blinn specular exponent (alpha) — higher = tighter highlight

	// ==== EXTRA CREDIT ADDED — Debug View Uniform ====
	uniform int debugView;        // 0=full shading, 1=show normals as color, 2=diffuse only, 3=specular only
	// ==== END EXTRA CREDIT ====

	void main()
	{
		// [TO-DO] Implement Blinn-Phong shading.
		//
		// You have everything you need:
		//   N = normalize(vNormal)                  — surface normal (view space)
		//   L = normalize(lightDir)                 — light direction (view space, already set by the UI)
		//   V = normalize(-vPos)                    — view direction (camera is at origin in view space)
		//   H = normalize(L + V)                    — half-vector
		//
		//   diffuse  = max(dot(N, L), 0.0)
		//   specular = pow(max(dot(N, H), 0.0), shininess)
		//
		//   Kd = showTex ? texture(textureSampler, vTexCoord).rgb : vec3(1.0)
		//   Ks = vec3(1.0)
		//   I  = vec3(1.0)   (white light)
		//
		//   color = I * (Kd * diffuse + Ks * specular)

		// ==== EXTRA CREDIT ADDED — Debug View Mode ====
		// Once you have N, diffuse, specular, and Kd computed above, uncomment:
		// if (debugView == 1) { fragColor = vec4(N * 0.5 + 0.5, 1.0); return; }
		// if (debugView == 2) { fragColor = vec4(Kd * diffuse, 1.0); return; }
		// if (debugView == 3) { fragColor = vec4(Ks * specular, 1.0); return; }
		// ==== END EXTRA CREDIT ====

		fragColor = vec4(1,gl_FragCoord.z*gl_FragCoord.z,0,1); // [TO-DO] replace with shaded color
	}
`;


class MeshDrawer
{
	// The constructor is a good place for taking care of the necessary initializations.
	constructor()
	{
		// Compile the shader program
		this.prog = InitShaderProgram( meshVS, meshFS );

		// Get the ids of the uniform variables in the shaders
		this.mvpLoc         = gl.getUniformLocation(this.prog, 'mvp');             // model-view-projection matrix (4x4)
		this.mvLoc          = gl.getUniformLocation(this.prog, 'mv');              // model-view matrix (4x4), for transforming positions to view space
		this.nMatLoc        = gl.getUniformLocation(this.prog, 'nMat');            // normal matrix (3x3), for transforming normals to view space
		this.swapYZLoc      = gl.getUniformLocation(this.prog, 'swapYZAxes');      // bool: whether to swap Y and Z axes
		this.texSamplerLoc  = gl.getUniformLocation(this.prog, 'textureSampler');  // texture unit index for the loaded image
		this.showTexLoc     = gl.getUniformLocation(this.prog, 'showTex');         // bool: use texture as diffuse color or white
		this.lightDirLoc    = gl.getUniformLocation(this.prog, 'lightDir');        // light direction vector in view space (vec3)
		this.shininessLoc   = gl.getUniformLocation(this.prog, 'shininess');       // Blinn specular exponent (float)

		// ==== EXTRA CREDIT ADDED — Debug View Uniform Location ====
		this.debugViewLoc   = gl.getUniformLocation(this.prog, 'debugView');       // int: which shading term to isolate (0=full, 1=normals, 2=diffuse, 3=specular)
		// ==== END EXTRA CREDIT ====

		// Get the ids of the vertex attributes in the shaders
		this.posLoc      = gl.getAttribLocation(this.prog, 'pos');        // per-vertex position (vec3)
		this.texCoordLoc = gl.getAttribLocation(this.prog, 'texCoord');   // per-vertex texture coordinate (vec2)
		this.normalLoc   = gl.getAttribLocation(this.prog, 'normal');     // per-vertex normal (vec3)

		// Create buffers
		this.vertBuffer   = gl.createBuffer();    // holds vertex positions uploaded by setMesh
		this.texBuffer    = gl.createBuffer();    // holds texture coordinates uploaded by setMesh
		this.normalBuffer = gl.createBuffer();    // holds vertex normals uploaded by setMesh
		this.texture      = gl.createTexture();   // holds the texture image uploaded by setTexture

		// Defensively initialize other attributes
		this.numTriangles = 0;
		this.hasTexture   = false;
	}

	// This method is called every time the user opens an OBJ file.
	// The arguments of this function is an array of 3D vertex positions,
	// an array of 2D texture coordinates, and an array of vertex normals.
	// Every item in these arrays is a floating point value, representing one
	// coordinate of the vertex position or texture coordinate.
	// Every three consecutive elements in the vertPos array forms one vertex
	// position and every three consecutive vertex positions form a triangle.
	// Similarly, every two consecutive elements in the texCoords array
	// form the texture coordinate of a vertex and every three consecutive
	// elements in the normals array form a vertex normal.
	// Note that this method can be called multiple times.
	setMesh( vertPos, texCoords, normals )
	{
		this.numTriangles = vertPos.length / 9;

		gl.bindBuffer(gl.ARRAY_BUFFER, this.vertBuffer);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertPos), gl.STATIC_DRAW);

		gl.bindBuffer(gl.ARRAY_BUFFER, this.texBuffer);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(texCoords), gl.STATIC_DRAW);

		gl.bindBuffer(gl.ARRAY_BUFFER, this.normalBuffer);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);
	}

	// This method is called when the user changes the state of the
	// "Swap Y-Z Axes" checkbox.
	// The argument is a boolean that indicates if the checkbox is checked.
	swapYZ( swap )
	{
		gl.useProgram(this.prog);
		gl.uniform1i(this.swapYZLoc, swap ? 1 : 0);
	}

	// This method is called to draw the triangular mesh.
	// The arguments are the model-view-projection transformation matrixMVP,
	// the model-view transformation matrixMV, the same matrix returned
	// by the GetModelViewMatrix function above, and the normal
	// transformation matrix, which is the inverse-transpose of matrixMV.
	draw( matrixMVP, matrixMV, matrixNormal )
	{
		gl.useProgram(this.prog);

		// Upload matrices
		gl.uniformMatrix4fv(this.mvpLoc, false, matrixMVP);
		gl.uniformMatrix4fv(this.mvLoc,  false, matrixMV);
		gl.uniformMatrix3fv(this.nMatLoc, false, matrixNormal);

		// Bind and configure vertex position buffer
		gl.bindBuffer(gl.ARRAY_BUFFER, this.vertBuffer);
		gl.vertexAttribPointer(this.posLoc, 3, gl.FLOAT, false, 0, 0);
		gl.enableVertexAttribArray(this.posLoc);

		// Bind and configure texture coordinate buffer
		gl.bindBuffer(gl.ARRAY_BUFFER, this.texBuffer);
		gl.vertexAttribPointer(this.texCoordLoc, 2, gl.FLOAT, false, 0, 0);
		gl.enableVertexAttribArray(this.texCoordLoc);

		// Bind and configure normal buffer
		gl.bindBuffer(gl.ARRAY_BUFFER, this.normalBuffer);
		gl.vertexAttribPointer(this.normalLoc, 3, gl.FLOAT, false, 0, 0);
		gl.enableVertexAttribArray(this.normalLoc);

		// Activate + bind the texture
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.texture);

		gl.drawArrays(gl.TRIANGLES, 0, this.numTriangles * 3);
	}

	// This method is called to set the texture of the mesh.
	// The argument is an HTML IMG element containing the texture data.
	setTexture( img )
	{
		// Bind the texture
		gl.bindTexture(gl.TEXTURE_2D, this.texture);

		// Set the texture image data using the following command.
		gl.texImage2D( gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img );

		// Set parameters
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		gl.generateMipmap(gl.TEXTURE_2D);

		gl.useProgram(this.prog);
		gl.uniform1i(this.texSamplerLoc, 0);

		// Mark that we now have a loaded texture
		this.hasTexture = true;

		// If "Show Texture" checkbox is already checked, enable texture display
		var showTextureCheckbox = document.getElementById('show-texture');
		if (showTextureCheckbox && showTextureCheckbox.checked) {
			gl.uniform1i(this.showTexLoc, 1);
		}
	}

	// This method is called when the user changes the state of the
	// "Show Texture" checkbox.
	// The argument is a boolean that indicates if the checkbox is checked.
	showTexture( show )
	{
		if (!this.hasTexture && show) {
			console.warn("Cannot show texture - no texture loaded yet");
			return;
		}
		gl.useProgram(this.prog);
		gl.uniform1i(this.showTexLoc, show ? 1 : 0);
	}

	// This method is called to set the incoming light direction
	setLightDir( x, y, z )
	{
		gl.useProgram(this.prog);
		gl.uniform3f(this.lightDirLoc, x, y, z);
	}

	// This method is called to set the shininess of the material
	setShininess( shininess )
	{
		gl.useProgram(this.prog);
		gl.uniform1f(this.shininessLoc, shininess);
	}

	// ==== EXTRA CREDIT ADDED — Debug View Mode ====
	// Selects which shading term to display.
	// 0 = full shading (default), 1 = normals, 2 = diffuse only, 3 = specular only.
	setDebugView( mode )
	{
		gl.useProgram(this.prog);
		gl.uniform1i(this.debugViewLoc, mode);
	}
	// ==== END EXTRA CREDIT ====
}
