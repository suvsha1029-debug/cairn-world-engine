// Renderer-independent world data. Coordinates and elevations are in metres.
#include <cmath>
#include <cstdint>
#include <algorithm>
namespace {
constexpr int N=193, V=N*N, MAX_TREES=5000, SIDE=4;
constexpr float WIDTH=512.f, STEP=WIDTH/(N-1);
alignas(16) float positions[V*3], normals[V*3], colours[V*4], slope[V], matrices[MAX_TREES*16];
uint16_t triangles[(N-1)*(N-1)*6];
uint32_t ends[SIDE*SIDE], random_state;
struct Tree { float x,y,z,h,w,angle; int cell; };
Tree trees[MAX_TREES];
uint32_t mix(uint32_t x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;return x^(x>>16);}
float unit(uint32_t n){return float(n>>8)*(1.f/16777216.f);}
float rand01(){random_state+=0x9e3779b9u;return unit(mix(random_state));}
float sat(float f){return std::clamp(f,0.f,1.f);}
float blend(float a,float b,float t){return a+(b-a)*t;}
float noise(float x,float z,uint32_t seed){
 int i=int(std::floor(x)),j=int(std::floor(z));float u=x-i,v=z-j;
 u=u*u*(3-2*u);v=v*v*(3-2*v);
 auto h=[&](int a,int b){return unit(mix(seed^uint32_t(a)*0x1f123bb5u^uint32_t(b)*0x5f356495u));};
 return blend(blend(h(i,j),h(i+1,j),u),blend(h(i,j+1),h(i+1,j+1),u),v);
}
float fractal(float x,float z,uint32_t s,float rough){
 float sum=0,w=1,total=0;
 for(int o=0;o<5;o++){sum+=(noise(x,z,s+o*101)-.5f)*w;total+=w;w*=.31f+.32f*rough;
 float a=1.86f*x-.83f*z;z=.83f*x+1.86f*z;x=a;}
 return sum/total;
}
float peak(float x,float z,float cx,float cz,float sx,float sz){
 float a=(x-cx)/sx,b=(z-cz)/sz;
 return std::exp(-1.45f*(a*a+b*b));
}
float H(int i,int j){return positions[(j*N+i)*3+1];}
float surface(float x,float z){
 float gx=std::clamp((x+256)/STEP,0.f,float(N-1)),gz=std::clamp((z+256)/STEP,0.f,float(N-1));
 int i=std::min(int(gx),N-2),j=std::min(int(gz),N-2);float u=gx-i,v=gz-j;
 return u+v<=1?H(i,j)+(H(i+1,j)-H(i,j))*u+(H(i,j+1)-H(i,j))*v:
 H(i+1,j+1)+(H(i,j+1)-H(i+1,j+1))*(1-u)+(H(i+1,j)-H(i+1,j+1))*(1-v);
}
}
extern "C" {
int grid_size(){return N;}
float* position_data(){return positions;} float* normal_data(){return normals;}
float* colour_data(){return colours;} uint16_t* index_data(){return triangles;}
float* tree_data(){return matrices;} uint32_t* tree_ends(){return ends;}
float ground_y(float x,float z){return surface(x,z);}
int generate(uint32_t seed,float elevation,float rough,int desired,float treeHeight){
 desired=std::clamp(desired,0,MAX_TREES);rough=sat(rough);elevation=std::clamp(elevation,15.f,150.f);
 treeHeight=std::clamp(treeHeight,2.f,18.f);random_state=seed;
 const float shift=(rand01()-.5f)*53,shiftZ=(rand01()-.5f)*34;
 int ix=0;
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){
  int k=j*N+i;float x=-256+i*STEP,z=-256+j*STEP;
  float warp=fractal(x*.010f,z*.010f,seed+9,rough),xx=x+warp*47,zz=z+warp*29;
  float mountain=std::max({peak(xx,zz,-102+shift,123+shiftZ,104,85)*.94f,
   peak(xx,zz,2+shift,162+shiftZ,79,67)*1.12f,peak(xx,zz,133+shift,105,108,74)*.8f,
   peak(xx,zz,-184,-30,75,119)*.48f});
  float n=fractal(xx*.025f,zz*.025f,seed,rough),fold=1-std::abs(2*noise(xx*.041f,zz*.027f,seed+2)-1);
  float h=elevation*(.105f+warp*.32f+n*.11f+mountain*(.75f+n*(.63f+rough*.75f)+fold*.16f));
  positions[3*k]=x;positions[3*k+1]=h;positions[3*k+2]=z;
  if(i<N-1&&j<N-1){triangles[ix++]=k;triangles[ix++]=k+1;triangles[ix++]=k+N;
   triangles[ix++]=k+1;triangles[ix++]=k+N+1;triangles[ix++]=k+N;}
 }
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){
  int k=j*N+i,l=std::max(0,i-1),r=std::min(N-1,i+1),t=std::max(0,j-1),b=std::min(N-1,j+1);
  float dx=(H(r,j)-H(l,j))/((r-l)*STEP),dz=(H(i,b)-H(i,t))/((b-t)*STEP);
  slope[k]=std::sqrt(dx*dx+dz*dz);
  float inv=1/std::sqrt(1+dx*dx+dz*dz);
  normals[k*3]=-dx*inv;normals[k*3+1]=inv;normals[k*3+2]=-dz*inv;
  float n=noise(i*.085f,j*.085f,seed+4),grain=noise(i*.76f,j*.76f,seed+18);
  float stone=sat((slope[k]-.33f)*2.4f+(H(i,j)/elevation-.62f)*1.7f+n*.37f);
  float snow=sat((H(i,j)/elevation-.77f)*4.3f+(n-.5f)*.95f-.45f*slope[k]);
  float moss[3]={.24f+n*.20f,.35f+n*.13f,.17f+n*.09f};
  float rock[3]={.43f,.45f,.44f},ice[3]={.85f,.88f,.88f};
  for(int c=0;c<3;c++)colours[k*4+c]=blend(blend(moss[c],rock[c],stone),ice[c],snow)*(.89f+grain*.19f);
  colours[k*4+3]=1;
 }
 int count=0;
 std::fill(ends,ends+16,0);
 for(int attempt=0;count<desired && attempt<desired*100+100;attempt++){
  float x=rand01()*502-251,z=rand01()*502-251,y=surface(x,z);
  int i=int((x+256)/STEP),j=int((z+256)/STEP);
  if(y/elevation>.72f||slope[j*N+i]>.78f||rand01()> .10f+.90f*noise(x*.025f,z*.025f,seed+81))continue;
  int cell=std::min(3,int((z+256)/128))*4+std::min(3,int((x+256)/128));
  float h=treeHeight*(.66f+.72f*rand01()),w=h*(.85f+.3f*rand01());
  trees[count++]={x,y,z,h,w,rand01()*6.2831853f,cell};ends[cell]++;
 }
 uint32_t cursor[16],total=0;
 for(int c=0;c<16;c++){cursor[c]=total;total+=ends[c];ends[c]=total;}
 for(int i=0;i<count;i++){
  const auto &t=trees[i];float* m=matrices+16*cursor[t.cell]++;std::fill(m,m+16,0.f);
  float s=std::sin(t.angle),c=std::cos(t.angle);
  m[0]=c*t.w;m[2]=-s*t.w;m[5]=t.h;m[8]=s*t.w;m[10]=c*t.w;m[12]=t.x;m[13]=t.y;m[14]=t.z;m[15]=1;
 }
 return count;
}
}
