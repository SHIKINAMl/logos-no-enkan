# 記録用。元の作業フォルダのファイル名（Z3.npy など）に依存するため、このままでは動かない。
# 考え方と結果は docs/検討メモ.md を参照。
import numpy as np,json
from itertools import permutations
Z=np.load('Z.npy');K=json.load(open('keep.json'));I={w:i for i,w in enumerate(K)}
n=lambda v:v/np.linalg.norm(v);r=np.random.default_rng(9);pool=np.arange(100,5000)
a=Z[r.choice(pool,60000)];b=Z[r.choice(pool,60000)];c=np.sort((a*b).sum(1));print('cos pct',np.percentile(c,[1,5,10,50,90,95,99]).round(2))
pos=np.sort(c[c>0]);neg=np.sort(-c[c<=0]);med=np.median(c)
def swing(x): # 0..100 by rarity on own side
    return 100*(np.searchsorted(pos,x)/len(pos) if x>0 else np.searchsorted(neg,-x)/len(neg))
def nb(s,k,N=5000):
    q=Z[100:N]@Z[s];return 100+np.argsort(-q)[:k]
def deck(kind):
    s=r.choice(pool)
    if kind=='ばらばら':return r.choice(pool,8,replace=False)
    if kind=='1テーマ':return r.choice(nb(s,60),8,replace=False)
    far=100+np.argsort(Z[100:5000]@Z[s])[:60]
    if kind=='対立2テーマ':return np.concatenate([r.choice(nb(s,60),4,replace=False),r.choice(far,4,replace=False)])
    t=r.choice(pool);return np.concatenate([r.choice(nb(s,60),4,replace=False),r.choice(nb(t,60),4,replace=False)])
def best(d,f):
    G=Z[d]@Z[d].T;return max(f(o,G,d) for o in permutations(range(8),4))
dist=lambda o,G,d:sum(100*(1-G[o[i],o[i+1]]) for i in range(3))
S=np.vectorize(swing)
def mk(G):return S(G)
def swingf(o,G,d):return sum(d[0][o[i],o[i+1]] for i in range(3))
def target(o,G,d):# enemy stance: wanted cos per edge
    return sum(100*max(0,1-abs(G[o[i],o[i+1]]-d[1][i])/.5) for i in range(3))
def ana(o,G,d):
    X=Z[d[2]];u=X[o[1]]-X[o[0]];v=X[o[3]]-X[o[2]];return 100*max(0,(u@v)/np.linalg.norm(u)/np.linalg.norm(v))
for kind in('ばらばら','1テーマ','無関係2テーマ','対立2テーマ'):
    R={k:[] for k in('dist','swing','target','ana')}
    for _ in range(40):
        d=deck(kind);G=Z[d]@Z[d].T;D=(mk(G),r.choice([-.25,0,.5],3),d)
        R['dist'].append(max(dist(o,G,D) for o in permutations(range(8),4)));R['swing'].append(max(swingf(o,G,D) for o in permutations(range(8),4)))
        R['target'].append(max(target(o,G,D) for o in permutations(range(8),4)));R['ana'].append(max(ana(o,G,D) for o in permutations(range(8),4)))
    print(kind,{k:int(np.median(v)) for k,v in R.items()})
rs=[sum(swing(Z[s[i]]@Z[s[i+1]]) for i in range(3)) for s in (r.choice(pool,4,replace=False) for _ in range(3000))];print('swing random 4',np.percentile(rs,[5,50,95]).round())
q=[]
for _ in range(300):
    s=r.choice(pool,4,replace=False);x=[sum(swing(Z[o[i]]@Z[o[i+1]]) for i in range(3)) for o in permutations(s)];q.append(max(x)/max(1,min(x)))
print('swing order ratio',np.median(q).round(2))
for w in (['昼','夜','夏','冬'],['王','女王','男','女'],['海','船','空','飛行機'],['犬','子犬','猫','子猫'],['朝','朝食','夜','夕食'],['剣','騎士','杖','魔女'],['昼','夏','夜','冬']):
    if all(x in I for x in w):
        X=[Z[I[x]] for x in w];u=X[1]-X[0];v=X[3]-X[2];print('analogy',w,round(float(u@v/np.linalg.norm(u)/np.linalg.norm(v)),2))
    else:print('missing',[x for x in w if x not in I])
for x,y in (('竜','剣'),('竜','支出'),('竜','椅子'),('海','島'),('海','会議'),('夜','朝'),('祈り','鎮魂'),('残業','宝')):
    if x in I and y in I:print(x,y,round(float(Z[I[x]]@Z[I[y]]),2),round(swing(Z[I[x]]@Z[I[y]])))
