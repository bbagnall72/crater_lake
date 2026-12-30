// The projections use bind-pose positions and normals, so they move with the gait
// and with the mammoth's hinged head. Bounds and masks are baked by dream_projection.py.
export const mammothProjection = `
  uniform sampler2D referencePhoto;

  vec4 mammothTile(vec2 photo, vec4 bounds, vec2 tile) {
    vec2 uv=(photo-bounds.xz)/(bounds.yw-bounds.xz);
    vec2 safeUV=clamp(vec2(uv.x,1.-uv.y),0.,1.);
    vec4 sampleColor=texture2D(referencePhoto,(tile+(.015625+.96875*safeUV))*.25);
    sampleColor.a*=step(0.,min(uv.x,uv.y))*step(max(uv.x,uv.y),1.);
    return sampleColor;
  }

  vec4 mammothViews(vec3 p, vec3 n, float row, vec4 front, vec4 side) {
    vec4 end=mammothTile(p.xy,front,vec2(n.z<0. ? 1. : 0.,row));
    vec4 flank=mammothTile(p.zy,side,vec2(n.x<0. ? 3. : 2.,row));
    float across=smoothstep(.28,.73,abs(n.x)/(abs(n.x)+abs(n.z)+.001));
    vec2 weights=vec2((1.-across)*end.a,across*flank.a);
    float covered=weights.x+weights.y;
    return vec4((end.rgb*weights.x+flank.rgb*weights.y)/max(covered,.001),covered);
  }
`;

export function mammothColor(head: boolean) {
  return `
      vec3 bindN=normalize(sculptureLocalNormal);
      float bore=0.;
      if (fur>.5) {
        vec3 standing=p+${head ? 'vec3(0.,3.48,.70)' : 'vec3(0.)'};
        vec4 photo=mammothViews(standing,bindN,0.,vec4(-1.6,1.6,0.,5.3),vec4(-2.65,3.35,0.,5.3));
        float fleck=(hair-.45)*${head ? '.41' : '.49'};
        float fringe=step(.89,f);
        diffuseColor.rgb=mix(diffuseColor.rgb,photo.rgb*(.97+fleck),photo.a*mix(.88,.76,fringe)*dreamLight);
        diffuseColor.rgb*=1.+fleck*mix(.73,.34,photo.a);
      }
      ${head ? `
        if (brass>.5) {
          vec4 photo=mammothViews(p,bindN,1.,vec4(-1.53,1.53,-1.6,1.55),vec4(-.6,2.61,-1.6,1.55));
          if (f>.39) {
            vec2 disk=vec2(p.x,.974*(p.y-.74)-.228*(p.z-1.86));
            float depth=.228*(p.y-.74)+.974*(p.z-1.86);
            float radial=length(disk);
            bore=(1.-smoothstep(.08,.53,radial))*(1.-smoothstep(-.91,-.24,depth));
            photo=mammothTile(disk,vec4(-.78,.78,-.78,.78),vec2(0.,3.));
            photo.rgb*=1.-bore*.83;
          }
          diffuseColor.rgb=mix(diffuseColor.rgb,photo.rgb*vec3(1.11,1.11,1.02),photo.a*.89*dreamLight);
          diffuseColor.rgb*=1.-.44*bore;
        } else if (f>.64 && f<.87) {
          vec4 photo=mammothViews(p,bindN,2.,vec4(-1.53,1.53,-1.6,1.55),vec4(-.6,2.61,-1.6,1.55));
          diffuseColor.rgb=mix(diffuseColor.rgb,photo.rgb*vec3(.87,.87,.80),photo.a*.74*dreamLight);
        }
      ` : ''}
      float goldKey=smoothstep(-.40,.88,dot(bindN,normalize(vec3(.43,.56,.71))));
  `;
}

export const wildlifeProjection = `
  uniform sampler2D referencePhoto;
  uniform vec2 referenceTile;
`;

export const wildlifeColor = `
      if (fur>.5 || (f>.23 && f<.27)) {
        vec3 bindN=normalize(sculptureLocalNormal);
        vec2 uv=vec2((p.z+1.55)/3.1,1.-p.y/2.95);
        vec2 safeUV=clamp(uv,0.,1.)*vec2(.9375,.96875)+vec2(.03125,.015625);
        vec4 photo=texture2D(referencePhoto,(referenceTile+safeUV)*vec2(.25,.5));
        float profile=smoothstep(.27,.89,abs(bindN.x));
        float belly=smoothstep(-.74,-.14,bindN.y);
        float weight=profile*belly*photo.a*mix(.74,.18,step(.23,f));
        diffuseColor.rgb=mix(diffuseColor.rgb,photo.rgb*(.87+(hair-.42)*.34)*dreamLight,weight);
        float furFlow=texture2D(coatPhoto,vec2((p.z+p.y*.47)*17.,p.y*3.2+p.x*4.)).r;
        diffuseColor.rgb*=.88+.25*furFlow;
      }
`;
