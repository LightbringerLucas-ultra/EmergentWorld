import { stories, type Sample } from './macroSamples'

// Ordered stops in autonomous histories. No action, script or camera can
// alter the balance sheet, trade partner, duration of drought or outcome.
const crisis = { seed:'LUCAS-21', topic:'粮情', town:0, close:true, point:'粮仓' } as const
const guard = { seed:'AURORA-01', topic:'粮情', town:2, close:true, point:'田地' } as const
const mineral = { seed:'AURORA-01', topic:'矿源', town:0, close:true, point:'炭炉' } as const
const interruption = { ...mineral,seed:'SAND',town:3 } as const
const returning = { ...mineral,seed:'LUCAS-20',town:3,point:'关仓' } as const
const deserted = { seed:'DELIVERY-06',climate:'严酷',topic:'粮情',town:3,close:true,point:'粮仓' } as const
export const supplyTitles = [
  '云汀 · 繁忙商埠的长旱与粮荒',
  '青岚 · 靠储备度过旱季',
  '云汀 · 从本地采空到外矿接力',
  '鹿鸣 · 断供后另寻矿源',
  '鹿鸣 · 星矿从曙港到炭炉',
  '鹿鸣 · 有矿缺电，炉工换料',
  '鹿鸣 · 从短暂回稳到空城',
]
export const supplyStories: Sample[][] = [
  [
    {...crisis,title:'长旱将至',tick:220,phase:22,point:'田地',stage:'长旱来临'},
    {...crisis,title:'余粮见底',tick:225,phase:20,stage:'余粮告紧'},
    {...crisis,title:'田渠干涸',tick:228,phase:12,point:'田地'},
    {...crisis,title:'配给短缺',tick:228,phase:18},
    {...crisis,title:'开仓仍缺',tick:228,phase:22,stage:'义仓开仓'},
    {...crisis,title:'离乡避旱',tick:229,phase:16,point:'避旱'},
    {...crisis,title:'短暂吃饱',tick:229,phase:17,stage:'恢复足额'},
    {...crisis,title:'商埠告急',tick:233,phase:19,close:false,stage:'连季缺粮'},
    {...crisis,title:'海上济粮',tick:234,phase:8,point:'货队'},
    {...crisis,title:'救济到仓',tick:235,phase:18,stage:'济粮入仓'},
    {...crisis,title:'旱期过去',tick:236,phase:17,point:'田地',stage:'旱期结束'},
    {...crisis,title:'足额配给',tick:237,phase:16,stage:'恢复足额'},
    {...crisis,title:'粮仓回稳',tick:241,phase:18,stage:'粮仓回稳'},
    {...crisis,title:'避旱返乡',tick:249,phase:22,point:'田地',stage:'避旱返抵'},
  ],
  [
    {...guard,title:'水丰粮足',tick:176,phase:22,stage:'长旱来临'},
    {...guard,title:'旱中留粮',tick:184,phase:24,point:'粮仓',stage:'备荒预警'},
    {...guard,title:'水尽粮足',tick:185,phase:18,stage:'旱期结束'},
    {...guard,title:'靠储备过旱',tick:185,phase:21,point:'粮仓'},
    {...guard,title:'田地复绿',tick:189,phase:18},
  ],
  [
    {...mineral,title:'最后一层',tick:18,phase:10,point:'矿点',stage:'薄矿预警'},
    {...mineral,title:'矿点采空',tick:21,phase:11,point:'矿点',stage:'本地采空'},
    {...mineral,title:'矿工归仓',tick:21,phase:19,point:'公仓'},
    {...mineral,title:'仓矿开炉',tick:57,phase:12,stage:'转用仓矿'},
    {...mineral,title:'留矿待需',tick:87,phase:12},
    {...mineral,title:'改向青岚',tick:91,phase:12,close:false,stage:'改向求矿'},
    {...mineral,title:'炉火熄灭',tick:93,phase:0,stage:'炭炉待矿'},
    {...mineral,title:'外矿抵仓',tick:94,phase:6,point:'公仓',stage:'新源交割'},
    {...mineral,title:'重新点火',tick:95,phase:13,stage:'重新投料'},
    {...mineral,title:'金属交仓',tick:95,phase:23,stage:'复炉交货'},
    {...mineral,title:'连续三批',tick:99,phase:23,stage:'供矿回稳'},
  ],
  [
    {...interruption,title:'青岚发矿',tick:175,phase:16,close:false},
    {...interruption,title:'禁运退货',tick:176,phase:23,close:false,stage:'运矿中断'},
    {...interruption,title:'断料待工',tick:178,phase:0,stage:'炭炉待矿'},
    {...interruption,title:'转购望舒',tick:181,phase:12,close:false,stage:'改向求矿'},
    {...interruption,title:'新源接上',tick:183,phase:23,point:'公仓',stage:'新源交割'},
    {...interruption,title:'重启浇铸',tick:184,phase:13,stage:'重新投料'},
  ],
  [
    {...returning,title:'星矿启航',tick:284,phase:22,stage:'星矿离港'},
    {...returning,title:'空炉待矿',tick:294,phase:0,point:'炭炉',stage:'炭炉待矿'},
    {...returning,title:'抵港封存',tick:296,phase:22,stage:'星矿抵港'},
    {...returning,title:'星矿通关',tick:297,phase:22,point:'公仓',stage:'星矿转仓'},
    {...returning,title:'领矿进炉',tick:298,phase:5,point:'炉工'},
    {...returning,title:'焙烧矿料',tick:298,phase:11,point:'炭炉',stage:'重新投料'},
    {...returning,title:'复炉交货',tick:298,phase:22,point:'炭炉',stage:'复炉交货'},
  ],
  [
    {...returning,title:'炉工出门',tick:309,phase:0,point:'炭炉'},
    {...returning,title:'有矿缺能',tick:309,phase:2,point:'炭炉',stage:'鼓风缺能'},
    {...returning,title:'能量迟到',tick:309,phase:18,point:'炭炉'},
    {...returning,title:'改用木材',tick:310,phase:2,point:'炉工',stage:'改用木材'},
    {...returning,title:'柴火焙烧',tick:310,phase:11,point:'炭炉'},
    {...returning,title:'换料交仓',tick:310,phase:23,point:'公仓'},
  ],
  [
    {...deserted,title:'存粮百份',tick:36,phase:22,point:'田地',stage:'长旱来临'},
    {...deserted,title:'开仓离乡',tick:40,phase:22,point:'避旱',stage:'离乡避旱'},
    {...deserted,title:'买粮仍缺',tick:43,phase:19,stage:'连季缺粮'},
    {...deserted,title:'旱尽粮空',tick:47,phase:19,stage:'旱期结束'},
    {...deserted,title:'暴雨欠收',tick:48,phase:19,point:'田地',stage:'饥饿离世'},
    {...deserted,title:'第二船济粮',tick:51,phase:19,stage:'恢复足额'},
    {...deserted,title:'六人回稳',tick:56,phase:19,stage:'粮仓回稳'},
    {...deserted,title:'再缺口粮',tick:60,phase:19,stage:'配给短缺'},
    {...deserted,title:'末班粮运',tick:73,phase:12,point:'货队',stage:'购粮启运'},
    {...deserted,title:'无人领粮',tick:74,phase:19,point:undefined,stage:'饥饿离世'},
    {...deserted,title:'退粮空城',tick:74,phase:22,close:false,stage:'粮运中断'},
  ],
]
export const supplyCases=supplyStories.flat()
export const everyStory=[...stories,...supplyStories]
export const allScenes=everyStory.flat()
