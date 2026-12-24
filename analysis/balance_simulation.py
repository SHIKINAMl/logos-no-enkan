# 記録用。元の作業フォルダのファイル名（Z3.npy など）に依存するため、このままでは動かない。
# 考え方と結果は docs/検討メモ.md を参照。
import numpy as np,json
from itertools import permutations
Z=np.load('Z3.npy');K=json.load(open('keep3.json'));I={w:i for i,w in enumerate(K)}
V=np.load('model/vectors',mmap_mode='r');R=dict(zip(json.load(open('words.json')),np.load('rows.npy')))
nr=np.array([np.linalg.norm(V[R[w]]) for w in K]);P=(10+nr.argsort().argsort()/len(K)*89).round();json.dump([{'pow':P.astype(int).tolist()}],open('g2/power.json','w'),separators=(',',':'))
r=np.random.default_rng(3);pool=np.arange(100,5000);a=Z[r.choice(pool,80000)];b=Z[r.choice(pool,80000)];c=(a*b).sum(1);c=c[c<.999]
pos=np.sort(c[c>0]);neg=np.sort(-c[c<=0]);qs=np.linspace(0,1,41);T={'pos':np.quantile(pos,qs).round(4).tolist(),'neg':np.quantile(neg,qs).round(4).tolist()};json.dump(T,open('g2/tab.json','w'));print('cos',np.percentile(c,[1,5,50,95,99]).round(2))
sw=lambda x:100*np.interp(abs(x),T['pos'] if x>0 else T['neg'],qs)
af=lambda x:1+2*sw(x)/100 if x<0 else 1-.7*sw(x)/100
SE=[I[w] for w in '台所 森 海 学校 図書館 駅 庭 工場 教会 市場 劇場 雪 音楽 星 動物 薬 城 船 洞窟 天気 料理 裁縫 宇宙 武器 宝石'.split()]
EN=[w for w in '影 霧 狼 嵐 毒 吹雪 竜 迷宮 悪夢 鎖 沈黙 孤独 炎 雷 亡霊 怪物 氷 錆 借金 退屈 寝坊 蛇 蜘蛛 津波 砂漠 仮面 人形 呪い 忘却 骸骨 魔女 残業 面接 渋滞 宿題 試験 税金 会議 騒音 行列 虫歯 請求 監視 規則 噂 嫉妬 死 時間 世界 永遠 運命 虚無'.split() if w in I];print(len(EN))
def bundle():
    s=r.choice(SE);o=np.argsort(-(Z[:8000]@Z[s]))[1:150];return [s]+list(r.choice(o,4,replace=False))+list(r.choice(pool,3,replace=False))
def fight(h,pw,e,mode):
    E=Z[e].copy();d=0;hits=[]
    G=[[sw(Z[x]@Z[y])*(pw[x]+pw[y])/100 if x!=y else 0 for y in h] for x in h]
    O=list(permutations(range(len(h)),4))
    for t in range(4):
        if mode=='rand':o=O[r.integers(len(O))];x=sum(G[o[i]][o[i+1]] for i in range(3))
        else:
            A=[af(Z[w]@E) if mode=='all' else 1 for w in h];x,o=max((sum(G[o[i]][o[i+1]] for i in range(3))*A[o[3]],o) for o in O);x=sum(G[o[i]][o[i+1]] for i in range(3))
        d+=x*af(Z[h[o[3]]]@E);E=E+.5*Z[h[o[3]]];E/=np.linalg.norm(E);hits.append(d)
    return d,o
for mode in('rand','edge','all'):
    res=[[] for _ in range(5)]
    for _ in range(150 if mode=='rand' else 25):
        h=bundle();h=list(dict.fromkeys(h));pw={w:P[w] for w in h}
        for n,w in enumerate(r.choice(EN,5,replace=False)):
            e=I[w]
            if e in h:continue
            res[n].append(fight(h,pw,e,mode)[0]);h=h+[e];pw[e]=min(150,P[e]*1.5)
            if len(h)>10:h.pop(1)
    print(mode,[np.percentile(x,[20,50,80]).round().astype(int).tolist() for x in res])
