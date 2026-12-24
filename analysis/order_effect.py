# 記録用。元の作業フォルダのファイル名（Z3.npy など）に依存するため、このままでは動かない。
# 考え方と結果は docs/検討メモ.md を参照。
import numpy as np,json
from itertools import permutations
Z=np.load('Z.npy');K=json.load(open('keep.json'));I={w:i for i,w in enumerate(K)};P=np.array(json.load(open('pow.json')),float)
n=lambda v:v/np.linalg.norm(v);A=lambda c:float(np.clip(1.1-6*c,.3,4))
near=lambda v,ex:K[max(((c,i) for i,c in enumerate(Z@n(v)) if i not in ex))[1]]
def refl(v,a): return v-2*(v@a)*a
def rot(v,a,th): # rotate v toward a in span(v,a)
    v=n(v);b=n(a-(a@v)*v);return np.cos(th)*v+np.sin(th)*b
def now(s,e):return (P[s].sum()+P[s[0]])*A(n(Z[s].sum(0))@e),n(Z[s].sum(0))
def path(s,e):
    q=sum(1-Z[s[i]]@Z[s[i+1]] for i in range(3));return P[s].sum()*q*A(n(Z[s].sum(0))@e),n(Z[s].sum(0))
def seq(s,e): # words strike one by one; enemy shifts after each
    T=e;d=0
    for w in s:d+=P[w]*A(Z[w]@T);T=n(T+.5*Z[w])
    return d,T
def grow(s,e): # chain multiplier rises with jump from previous word
    m=1;d=P[s[0]]*A(Z[s[0]]@e)
    for a,b in zip(s,s[1:]):m+=max(0,1-Z[a]@Z[b])**2*1.5;d+=P[b]*m*A(Z[b]@e)
    return d,n(Z[s].sum(0))
def ops(s,e): # core, blend, dye out, turn
    v=Z[s[0]];v=n(v+.7*Z[s[1]]);v=n(v-1.0*Z[s[2]]);v=rot(v,Z[s[3]],np.pi/3)
    return P[s].sum()*A(v@e),v
r=np.random.default_rng(4);pool=np.arange(100,5000)
for nm,f in(('now',now),('path',path),('seq',seq),('grow',grow),('ops',ops)):
    q=[];w=[]
    for t in range(150):
        s=r.choice(pool,4,replace=False);e=Z[r.choice(pool)];R=[f(list(o),e) for o in permutations(s)];d=[x[0] for x in R];q.append(max(d)/min(d))
        if t<25:w.append(len({near(x[1],set(s)) for x in R}))
    print(nm,'max/min',np.percentile(q,[25,50,75]).round(2),'distinct result words of 24',np.mean(w))
for ws in (['鏡','骨','月','祈り'],['祈り','月','骨','鏡'],['月','祈り','鏡','骨'],['沈黙','深海','竜','雪'],['雪','竜','深海','沈黙']):
    s=[I[w] for w in ws];e=Z[I['竜']];print(ws,'ops->',near(ops(s,e)[1],set(s)))
