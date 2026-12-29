import { appendLog, spawnRfqsInPlace } from './simulation';
import type { EventCategory, FabEvent, FabState } from './types';

function clampYield(y: number): number {
  return Number(Math.min(96, Math.max(38, y)).toFixed(1));
}

function clampRep(r: number): number {
  return Math.round(Math.min(100, Math.max(10, r)));
}

export const EVENT_CATEGORY_LABELS: Record<EventCategory, string> = {
  supply: '供应链与耗材',
  facility: '厂务与良率事故',
  market: '市场与客户博弈',
  hr: '人才与组织',
  policy: '资本与产业政策',
  tech: '工艺与设备奇遇'
};

export const SEMICONDUCTOR_EVENTS: FabEvent[] = [
  // ============== 1. 供应链与核心耗材 (5个) ==============
  {
    id: 'ev_photoresist',
    category: 'supply',
    title: '日系 ArF/KrF 光刻胶临时限供',
    desc: '海外特化工厂突发检修停产，主流光刻胶现货价格暴涨 40%，产线库存仅够维持 3 周。',
    options: [
      {
        label: '高价锁定现货库存',
        hint: '现金 -2.5 亿，产线良率与排产不受影响',
        apply: s => { s.cash = Number((s.cash - 2.5).toFixed(2)); appendLog(s, '高价锁定光刻胶现货（-2.5亿），保住交付。'); }
      },
      {
        label: '紧急切换国产光刻胶验证',
        hint: '短期良率 -4.5%，此后直接材料成本永久 -10%',
        apply: s => { s.yieldPct = clampYield(s.yieldPct - 4.5); s.matCostMult = Number((s.matCostMult * 0.9).toFixed(3)); appendLog(s, '切入国产光刻胶：短期良率回调 4.5%，材料长期降本 10%。'); }
      },
      {
        label: '主动降速熬过缺货期',
        hint: '未来 2 个月装机产能临时打 8 折',
        apply: s => { s.tempCapDebuffMonths = Math.max(s.tempCapDebuffMonths, 2); appendLog(s, '主动降速 2 个月应对光刻胶缺货。'); }
      }
    ]
  },
  {
    id: 'ev_wafer_price',
    category: 'supply',
    title: '12 英寸抛光硅片长约涨价',
    desc: '全球前五大硅片厂同步上调 300mm 硅片报价 15%，采购总监请求批示应对策略。',
    options: [
      {
        label: '预付定金锁定 12 英寸国产大硅片份额',
        hint: '现金 -2.0 亿，直接材料成本永久 -6%',
        apply: s => { s.cash = Number((s.cash - 2.0).toFixed(2)); s.matCostMult = Number((s.matCostMult * 0.94).toFixed(3)); appendLog(s, '预付 2.0 亿锁定国产 12 英寸硅片，长期材料降本 6%。'); }
      },
      {
        label: '接受海外硅片厂涨价',
        hint: '直接材料成本永久 +5%，良率 +1.0%',
        apply: s => { s.matCostMult = Number((s.matCostMult * 1.05).toFixed(3)); s.yieldPct = clampYield(s.yieldPct + 1.0); appendLog(s, '接受优质进口硅片涨价，良率微涨 1%。'); }
      }
    ]
  },
  {
    id: 'ev_hf_shortage',
    category: 'supply',
    title: '电子级超高纯氟化氢短缺',
    desc: '清洗与湿法刻蚀必需的 G5 级氢氟酸运输受阻，化学品供应商提出加急空运方案。',
    options: [
      {
        label: '批准加急空运保供',
        hint: '现金 -1.2 亿，口碑 +2',
        apply: s => { s.cash = Number((s.cash - 1.2).toFixed(2)); s.reputation = clampRep(s.reputation + 2); appendLog(s, '加急空运超高纯氟化氢（-1.2亿），准时交付保口碑。'); }
      },
      {
        label: '启用二级备选化学品供应商',
        hint: '零额外花费，但清洗良率临时 -3.0%',
        apply: s => { s.yieldPct = clampYield(s.yieldPct - 3.0); appendLog(s, '启用备选氟化氢供应商，短期良率回落 3%。'); }
      }
    ]
  },
  {
    id: 'ev_quartz_leadtime',
    category: 'supply',
    title: '刻蚀腔室石英环备件涨价断档',
    desc: '刻蚀机核心耗材硅电极与石英件交期拉长至半年，如不提前囤货将导致机台停机。',
    options: [
      {
        label: '一次性建立半年安全备件库',
        hint: '现金 -1.8 亿，未来 4 个月行情波动下产线极稳（口碑 +3）',
        apply: s => { s.cash = Number((s.cash - 1.8).toFixed(2)); s.reputation = clampRep(s.reputation + 3); appendLog(s, '建立石英备件安全库（-1.8亿），客户交付信心提升。'); }
      },
      {
        label: '采用翻新清洗再生石英件',
        hint: '仅花 0.5 亿，良率 -2.0%',
        apply: s => { s.cash = Number((s.cash - 0.5).toFixed(2)); s.yieldPct = clampYield(s.yieldPct - 2.0); appendLog(s, '使用再生石英件控本，良率轻微波动 -2%。'); }
      }
    ]
  },
  {
    id: 'ev_cmp_slurry',
    category: 'supply',
    title: '国产 CMP 研磨液厂商寻求联合验证',
    desc: '国内头部半导体材料商愿意免费提供 3 个月 CMP 抛光液，换取在你 12 英寸量产线上做验证背书。',
    options: [
      {
        label: '开放产线联合验证',
        hint: '短期良率 -2.5%，材料成本永久 -7%，现金 +1.0 亿验证费',
        apply: s => { s.cash = Number((s.cash + 1.0).toFixed(2)); s.yieldPct = clampYield(s.yieldPct - 2.5); s.matCostMult = Number((s.matCostMult * 0.93).toFixed(3)); appendLog(s, '联合验证国产 CMP 研磨液：获 1.0 亿验证费且长期降本 7%！'); }
      },
      {
        label: '婉拒验证，确保量产稳字当头',
        hint: '无波动，良率 +0.8%',
        apply: s => { s.yieldPct = clampYield(s.yieldPct + 0.8); appendLog(s, '拒绝新耗材验证以保量产稳定，良率 +0.8%。'); }
      }
    ]
  },

  // ============== 2. 厂务、安全与良率事故 (5个) ==============
  {
    id: 'ev_power_dip',
    category: 'facility',
    title: '园区电网 0.2 秒瞬时晃电',
    desc: '暴雨引发外部变电站瞬时电压骤降，洁净室 UPS 虽已切入，但部分光刻与刻蚀机台仍触发联锁急停。',
    options: [
      {
        label: '召回原厂工程师连夜抢修恢复',
        hint: '现金 -1.2 亿，避免在制晶圆报废',
        apply: s => { s.cash = Number((s.cash - 1.2).toFixed(2)); appendLog(s, '原厂团队通宵抢修晃电机台（-1.2亿），保住良率。'); }
      },
      {
        label: '自研设备团队逐步重启校准',
        hint: '省下抢修费，但本月良率 -4.0%',
        apply: s => { s.yieldPct = clampYield(s.yieldPct - 4.0); appendLog(s, '自研团队重启校准省下 1.2 亿，本月良率 -4%。'); }
      }
    ]
  },
  {
    id: 'ev_upw_particle',
    category: 'facility',
    title: '超纯水（UPW）系统微粒指标告警',
    desc: '厂务监测到超纯水回路 20nm 级微粒数接近红线，若不更换树脂与超滤膜将引发批量良率雪崩。',
    options: [
      {
        label: '立刻更换全套进口超滤膜组件',
        hint: '现金 -1.5 亿，良率反升 +1.5%',
        apply: s => { s.cash = Number((s.cash - 1.5).toFixed(2)); s.yieldPct = clampYield(s.yieldPct + 1.5); appendLog(s, '更换超纯水超滤膜组件（-1.5亿），洁净度创历史新高！'); }
      },
      {
        label: '先做化学冲洗撑到下次大修',
        hint: '现金 -0.3 亿，良率 -3.5%',
        apply: s => { s.cash = Number((s.cash - 0.3).toFixed(2)); s.yieldPct = clampYield(s.yieldPct - 3.5); appendLog(s, '化学冲洗临时处置 UPW 告警，良率下滑 3.5%。'); }
      }
    ]
  },
  {
    id: 'ev_hvac_drift',
    category: 'facility',
    title: '黄光区温湿度控制漂移',
    desc: '夏季高温高湿导致光刻黄光区 MAU 空调精度偏离 ±0.2°C，套刻精度（Overlay）开始出现偏移。',
    options: [
      {
        label: '投入技改加装双冗余精密冷水机',
        hint: '现金 -1.6 亿，良率 +2.0%',
        apply: s => { s.cash = Number((s.cash - 1.6).toFixed(2)); s.yieldPct = clampYield(s.yieldPct + 2.0); appendLog(s, '黄光区精密温控技改完工（-1.6亿），良率 +2%。'); }
      },
      {
        label: '人工频繁抽检补偿光刻参数',
        hint: '良率 -2.0%，短期降产 1 个月（打 8 折）',
        apply: s => { s.yieldPct = clampYield(s.yieldPct - 2.0); s.tempCapDebuffMonths = Math.max(s.tempCapDebuffMonths, 1); appendLog(s, '人工抽检补偿黄光区温漂，本月节拍受限。'); }
      }
    ]
  },
  {
    id: 'ev_amhs_jam',
    category: 'facility',
    title: 'AMHS 天车轨道通信拥堵宕机',
    desc: 'CIM 调度服务器内存溢出导致中央天车轨道 40 台 OHT 集体暂停，晶圆盒积压在光刻区入口。',
    options: [
      {
        label: '请自动化大厂升级 RTD 实时派工算法',
        hint: '现金 -1.4 亿，产线顺畅且口碑 +3',
        apply: s => { s.cash = Number((s.cash - 1.4).toFixed(2)); s.reputation = clampRep(s.reputation + 3); appendLog(s, '升级 CIM/RTD 天车派工系统（-1.4亿），周转率提升。'); }
      },
      {
        label: '切换人工推车手搬晶圆盒应急',
        hint: '本月产能受限 20%（1 个月）',
        apply: s => { s.tempCapDebuffMonths = Math.max(s.tempCapDebuffMonths, 1); appendLog(s, '人工推车应急处理天车宕机，本月产能打 8 折。'); }
      }
    ]
  },
  {
    id: 'ev_mask_scratch',
    category: 'facility',
    title: '核心客户高价掩膜版（Mask）划伤',
    desc: '操作失误导致一套 28nm/55nm 关键层光罩受损，必须立刻重制并给客户一个交代。',
    options: [
      {
        label: '全额承担加急重制费并主动坦白',
        hint: '现金 -1.3 亿，客户认可你的诚信（口碑 +3）',
        apply: s => { s.cash = Number((s.cash - 1.3).toFixed(2)); s.reputation = clampRep(s.reputation + 3); appendLog(s, '全额承担光罩加急重制费（-1.3亿），赢得客户信任。'); }
      },
      {
        label: '尝试用修补机台修复凑合流片',
        hint: '现金 -0.3 亿，良率 -3.5%，口碑 -4',
        apply: s => { s.cash = Number((s.cash - 0.3).toFixed(2)); s.yieldPct = clampYield(s.yieldPct - 3.5); s.reputation = clampRep(s.reputation - 4); appendLog(s, '修复光罩勉强流片，良率受损且客户不满。'); }
      }
    ]
  },

  // ============== 3. 市场、硅周期与大客户 (5个) ==============
  {
    id: 'ev_giants_cut',
    category: 'market',
    title: '海外存储巨头宣布联合减产保价！',
    desc: '国际三大存储原厂削减 DDR3、SLC NAND 与 NOR 老旧产线产能，大批 Fabless 客户紧急寻找替代 Foundry！',
    options: [
      {
        label: '顺势提价并敞开接新询盘',
        hint: '未来 6 个月硅周期景气度额外 +12%，新增 2 份优质询盘',
        apply: s => { s.cycleBoostMonths = 6; s.cycleBoostVal = 0.12; spawnRfqsInPlace(s, 2); appendLog(s, '巨头减产保价！未来 6 月景气 +12% 并迎来 2 份急单。'); }
      },
      {
        label: '趁机给老客户返点巩固铁杆关系',
        hint: '现金 -1.0 亿，口碑 +10，新增 1 份询盘',
        apply: s => { s.cash = Number((s.cash - 1.0).toFixed(2)); s.reputation = clampRep(s.reputation + 10); spawnRfqsInPlace(s, 1); appendLog(s, '借涨价潮回馈老客户，口碑飙升 +10！'); }
      }
    ]
  },
  {
    id: 'ev_ai_edge_boom',
    category: 'market',
    title: 'AI 端侧硬件引爆利基 DRAM 需求',
    desc: 'AI 眼镜、机器人与边缘推理盒子出货暴增，对低功耗 PSRAM / LPDDR4 代工需求井喷！',
    options: [
      {
        label: '派 BD 团队举办存储代工生态峰会',
        hint: '现金 -0.8 亿，立刻带来 3 份新询盘且口碑 +5',
        apply: s => { s.cash = Number((s.cash - 0.8).toFixed(2)); s.reputation = clampRep(s.reputation + 5); spawnRfqsInPlace(s, 3); appendLog(s, '举办 AI 存储生态峰会，拿下 3 份新询盘！'); }
      },
      {
        label: '专心服务现有客户吃满行情溢价',
        hint: '未来 4 个月景气度额外 +8%',
        apply: s => { s.cycleBoostMonths = Math.max(s.cycleBoostMonths, 4); s.cycleBoostVal = Math.max(s.cycleBoostVal, 0.08); appendLog(s, '端侧 AI 拉动存储景气度 +8%。'); }
      }
    ]
  },
  {
    id: 'ev_winter_destock',
    category: 'market',
    title: '消费电子去库存突袭：现货杀价潮',
    desc: '下游手机与 PC 渠道库存积压，二线晶圆厂开始打 8 折价格战抢单。',
    options: [
      {
        label: '咬牙坚守报价体系，拒绝恶性价格战',
        hint: '未来 3 个月景气度 -10%，但品牌口碑 +4',
        apply: s => { s.cycleBoostMonths = 3; s.cycleBoostVal = -0.10; s.reputation = clampRep(s.reputation + 4); appendLog(s, '拒绝恶性价格战保住品牌溢价，但短期行情承压。'); }
      },
      {
        label: '砸研发费用转向高壁垒工控/车规工艺',
        hint: '现金 -1.8 亿，良率 +2.5%，新增 2 份优质询盘',
        apply: s => { s.cash = Number((s.cash - 1.8).toFixed(2)); s.yieldPct = clampYield(s.yieldPct + 2.5); spawnRfqsInPlace(s, 2); appendLog(s, '逆势投入 1.8 亿切入工控车规市场，良率与订单双收。'); }
      }
    ]
  },
  {
    id: 'ev_auto_audit',
    category: 'market',
    title: '头部新能源车企突击现场 VDA6.3 审核',
    desc: '国内销量第一的新能源车企派 15 人质量审核组入厂，若通过审核将极大提升厂口碑与高价长约机会。',
    options: [
      {
        label: '全厂高标准迎审并升级追溯系统',
        hint: '现金 -1.5 亿，口碑 +10，良率 +1.5%，新增 2 份询盘',
        apply: s => { s.cash = Number((s.cash - 1.5).toFixed(2)); s.reputation = clampRep(s.reputation + 10); s.yieldPct = clampYield(s.yieldPct + 1.5); spawnRfqsInPlace(s, 2); appendLog(s, '高分通过车规 VDA6.3 审核！口碑 +10！'); }
      },
      {
        label: '常规配合接待，不额外砸钱',
        hint: '口碑 +2',
        apply: s => { s.reputation = clampRep(s.reputation + 2); appendLog(s, '平稳完成车企日常审核，口碑 +2。'); }
      }
    ]
  },
  {
    id: 'ev_client_cancel',
    category: 'market',
    title: '中小消费电子客户资金断裂要求毁约',
    desc: '一家下游模组设计公司融资失败，要求立刻取消流片并拖欠尾款。',
    options: [
      {
        label: '启动法务追偿并没收定金',
        hint: '追回现金 +0.8 亿，但圈内风评小幅波动（口碑 -2）',
        apply: s => { s.cash = Number((s.cash + 0.8).toFixed(2)); s.reputation = clampRep(s.reputation - 2); appendLog(s, '依法没收违约客户定金 +0.8 亿。'); }
      },
      {
        label: '帮其把半成品晶圆转卖给现货渠道',
        hint: '收回现金 +0.4 亿，行业仗义美名远扬（口碑 +4）',
        apply: s => { s.cash = Number((s.cash + 0.4).toFixed(2)); s.reputation = clampRep(s.reputation + 4); appendLog(s, '妥善转售半成品帮客户止损，口碑 +4。'); }
      }
    ]
  },

  // ============== 4. 人才与组织博弈 (5个) ==============
  {
    id: 'ev_poaching',
    category: 'hr',
    title: '友商 1.5 倍高薪挖角 PIE 良率核心',
    desc: '新筹建的竞争对手晶圆厂正在疯狂挖你的光刻与良率整合（PIE）骨干工程师。',
    options: [
      {
        label: '发放留任奖金与核心期权池',
        hint: '现金 -1.5 亿，军心大振良率 +2.5%',
        apply: s => { s.cash = Number((s.cash - 1.5).toFixed(2)); s.yieldPct = clampYield(s.yieldPct + 2.5); appendLog(s, '发放 1.5 亿期权留任奖，良率反升 2.5%。'); }
      },
      {
        label: '坚持薪酬纪律，不参与恶性竞价',
        hint: 'PIE 流失 18 人，良率 -3.5%',
        apply: s => { s.staff.pie = Math.max(15, s.staff.pie - 18); s.yieldPct = clampYield(s.yieldPct - 3.5); appendLog(s, 'PIE 骨干流失 18 人，良率回落 3.5%。'); }
      }
    ]
  },
  {
    id: 'ev_veteran_join',
    category: 'hr',
    title: '台湾/韩国资深 12 英寸厂长带队来投',
    desc: '一位拥有 25 年存储晶圆厂经验的传奇工艺大师，愿带 20 名核心 PE/PIE 专家加盟你的工厂！',
    options: [
      {
        label: '重金礼聘整建制引进！',
        hint: '现金 -2.2 亿，PE +10、PIE +15，良率立刻 +4.5%',
        apply: s => { s.cash = Number((s.cash - 2.2).toFixed(2)); s.staff.pe += 10; s.staff.pie += 15; s.yieldPct = clampYield(s.yieldPct + 4.5); appendLog(s, '重金引进资深存储厂长团队！良率暴涨 +4.5%！'); }
      },
      {
        label: '仅聘请大师担任按月顾问',
        hint: '现金 -0.6 亿，良率 +1.5%',
        apply: s => { s.cash = Number((s.cash - 0.6).toFixed(2)); s.yieldPct = clampYield(s.yieldPct + 1.5); appendLog(s, '聘请资深工艺大师担任顾问，良率 +1.5%。'); }
      }
    ]
  },
  {
    id: 'ev_mfg_fatigue',
    category: 'hr',
    title: '四班两倒产线连续满载引发疲惫潮',
    desc: '制造部（MFG）员工连续三个月高强度倒班，误操作告警抬头，离职率上升。',
    options: [
      {
        label: '发季度达产奖金 + 扩招 25 名 MFG 替班',
        hint: '现金 -0.9 亿，MFG +25 人，良率 +1.2%',
        apply: s => { s.cash = Number((s.cash - 0.9).toFixed(2)); s.staff.mfg += 25; s.yieldPct = clampYield(s.yieldPct + 1.2); appendLog(s, '发奖金并扩招 25 名 MFG 缓解倒班疲劳。'); }
      },
      {
        label: '强化防呆规范但不发额外奖金',
        hint: 'MFG 离职 15 人，良率 -1.5%',
        apply: s => { s.staff.mfg = Math.max(15, s.staff.mfg - 15); s.yieldPct = clampYield(s.yieldPct - 1.5); appendLog(s, '产线高压导致 15 名 MFG 离职。'); }
      }
    ]
  },
  {
    id: 'ev_uni_coop',
    category: 'hr',
    title: '985 微电子学院抛来定向培养合作',
    desc: '顶尖高校希望与你共建“存储芯片工艺联合实验室”，每年定向输送大批硕士工程师。',
    options: [
      {
        label: '出资共建联合实验室',
        hint: '现金 -1.2 亿，PE +20、PIE +15，口碑 +4',
        apply: s => { s.cash = Number((s.cash - 1.2).toFixed(2)); s.staff.pe += 20; s.staff.pie += 15; s.reputation = clampRep(s.reputation + 4); appendLog(s, '共建高校联合实验室，收获 35 名微电子高材生！'); }
      },
      {
        label: '暂缓投入，先靠社招补血',
        hint: '无资金消耗',
        apply: s => { appendLog(s, '暂缓高校合作项目，保留现金流。'); }
      }
    ]
  },
  {
    id: 'ev_ai_fdc',
    category: 'hr',
    title: 'CIM 团队自研 AI 晶圆缺陷自动分类（ADC）',
    desc: '你的 IT/CIM 工程师利用大模型视觉技术写出一套晶圆表面缺陷自动识别算法，请求拨款买 GPU 服务器部署全厂。',
    options: [
      {
        label: '批准采购算力卡全厂上线 AI 质检',
        hint: '现金 -1.4 亿，综合良率永久跃升 +3.0%',
        apply: s => { s.cash = Number((s.cash - 1.4).toFixed(2)); s.yieldPct = clampYield(s.yieldPct + 3.0); appendLog(s, 'AI 晶圆缺陷识别系统全厂上线！良率跃升 +3.0%！'); }
      },
      {
        label: '先在小范围试验线试点',
        hint: '现金 -0.4 亿，良率 +0.8%',
        apply: s => { s.cash = Number((s.cash - 0.4).toFixed(2)); s.yieldPct = clampYield(s.yieldPct + 0.8); appendLog(s, '小规模试点 AI 质检，良率 +0.8%。'); }
      }
    ]
  },

  // ============== 5. 资本、政策与地缘 (5个) ==============
  {
    id: 'ev_local_grant',
    category: 'policy',
    title: '地方开发区发放集成电路流片补贴',
    desc: '管委会出台新政，对本年度持续投入研发的 12 英寸存储制造企业给予专项现金扶持。',
    options: [
      {
        label: '立刻申报领取流片研发补贴',
        hint: '现金直接 +4.5 亿元！',
        apply: s => { s.cash = Number((s.cash + 4.5).toFixed(2)); appendLog(s, '地方集成电路流片专项补贴到账 +4.5 亿元！'); }
      },
      {
        label: '申请置换为 3 年期低息厂房免租与技改包',
        hint: '现金 +2.5 亿，良率 +2.0%',
        apply: s => { s.cash = Number((s.cash + 2.5).toFixed(2)); s.yieldPct = clampYield(s.yieldPct + 2.0); appendLog(s, '领取技改扶持包：现金 +2.5 亿、良率 +2%。'); }
      }
    ]
  },
  {
    id: 'ev_low_rate_loan',
    category: 'policy',
    title: '政策性银行抛出设备技改低息专贷',
    desc: '国家开发银行系银团看中你的 12 英寸产线进展，愿提供一笔免抵押超低息中长期技改资金。',
    options: [
      {
        label: '全额提款用于扩产弹药',
        hint: '现金 +20.0 亿，负债 +16.0 亿（含 4 亿财政贴息！）',
        apply: s => { s.cash = Number((s.cash + 20.0).toFixed(2)); s.debt = Number((s.debt + 16.0).toFixed(2)); appendLog(s, '拿下政策性银行贴息专贷：现金 +20 亿（仅计负债 16 亿）！'); }
      },
      {
        label: '保持轻负债，拒绝新增借款',
        hint: '财务稳健，口碑 +2',
        apply: s => { s.reputation = clampRep(s.reputation + 2); appendLog(s, '婉拒技改贷款，保持稳健资产负债表。'); }
      }
    ]
  },
  {
    id: 'ev_tariff_shift',
    category: 'policy',
    title: '进口半导体耗材与零部件关税调整',
    desc: '海关对部分进口关键工艺耗材及备件出台免税白名单政策，需通过高新技术制造核验。',
    options: [
      {
        label: '聘请合规团队快速拿下免税资质',
        hint: '现金 -0.6 亿，直接材料成本永久 -5%',
        apply: s => { s.cash = Number((s.cash - 0.6).toFixed(2)); s.matCostMult = Number((s.matCostMult * 0.95).toFixed(3)); appendLog(s, '获批集成电路免税白名单，长期材料降本 5%！'); }
      },
      {
        label: '按普通通道缓慢排队办理',
        hint: '无额外成本',
        apply: s => { appendLog(s, '按常规流程提交免税材料。'); }
      }
    ]
  },
  {
    id: 'ev_fund_dd',
    category: 'policy',
    title: '国家产业大基金开展二期跟投尽调',
    desc: '产业投资机构看中你的存储 Foundry 稀缺性，愿额外追加一轮股权融资额度！',
    options: [
      {
        label: '开放产线数据全力配合尽调',
        hint: '现金 -0.5 亿中介费，额外解锁 +1 次产业基金融资轮次，口碑 +5',
        apply: s => { s.cash = Number((s.cash - 0.5).toFixed(2)); s.equityRoundsLeft += 1; s.reputation = clampRep(s.reputation + 5); appendLog(s, '通过产业大基金尽调！额外获得 +1 次 25 亿股权融资额度！'); }
      },
      {
        label: '拒绝稀释股权，专注自有现金流',
        hint: '无变化',
        apply: s => { appendLog(s, '婉拒追加股权融资，保留创始人控股权。'); }
      }
    ]
  },
  {
    id: 'ev_green_power',
    category: 'policy',
    title: '绿电光伏屋顶与余热回收补贴计划',
    desc: '能源局鼓励高耗能晶圆厂部署屋顶光伏与废水回收系统，并给予绿色制造现金奖励。',
    options: [
      {
        label: '投资建设零碳绿色晶圆厂设施',
        hint: '现金 -1.0 亿，获绿色补贴 +2.2 亿（净赚 1.2 亿！）且口碑 +4',
        apply: s => { s.cash = Number((s.cash + 1.2).toFixed(2)); s.reputation = clampRep(s.reputation + 4); appendLog(s, '绿色晶圆厂技改落地，净获补贴 +1.2 亿且赢得 ESG 口碑！'); }
      },
      {
        label: '厂务人手紧张，暂不改造',
        hint: '无变化',
        apply: s => { appendLog(s, '暂缓绿电改造项目。'); }
      }
    ]
  },

  // ============== 6. 工艺与设备奇遇 (5个) ==============
  {
    id: 'ev_used_auction',
    category: 'tech',
    title: '海外老牌晶圆厂关闭：二手整线设备拍卖',
    desc: '欧洲一座 12 英寸厂关停清仓，一批保养极佳的二手清洗/量测备件包打 5 折急售！',
    options: [
      {
        label: '果断出手抄底备件与关键组件',
        hint: '现金 -1.8 亿，材料与维护成本永久 -6%，良率 +1.5%',
        apply: s => { s.cash = Number((s.cash - 1.8).toFixed(2)); s.matCostMult = Number((s.matCostMult * 0.94).toFixed(3)); s.yieldPct = clampYield(s.yieldPct + 1.5); appendLog(s, '海外拍卖会抄底成功！耗材降本 6% 且良率 +1.5%。'); }
      },
      {
        label: '担心售后维保风险，放弃竞拍',
        hint: '稳健保守',
        apply: s => { appendLog(s, '放弃海外二手清仓拍卖，规避维保风险。'); }
      }
    ]
  },
  {
    id: 'ev_domestic_first_set',
    category: 'tech',
    title: '国产设备龙头邀你共推“首台套”示范验证',
    desc: '国内顶尖刻蚀/薄膜设备商愿提供 3.5 亿元专项验证资金，请你协助打磨新一代 12 英寸介质刻蚀工艺。',
    options: [
      {
        label: '接受邀请担任首台套示范验证基地',
        hint: '现金 +3.5 亿，短期良率 -2.0%，口碑 +4',
        apply: s => { s.cash = Number((s.cash + 3.5).toFixed(2)); s.yieldPct = clampYield(s.yieldPct - 2.0); s.reputation = clampRep(s.reputation + 4); appendLog(s, '承接国产设备首台套验证，到账研发补贴 +3.5 亿！'); }
      },
      {
        label: '等设备成熟后再考虑采购',
        hint: '无波动',
        apply: s => { appendLog(s, '暂未承接首台套验证，优先保证量产良率。'); }
      }
    ]
  },
  {
    id: 'ev_double_patterning',
    category: 'tech',
    title: 'TD 团队提出“自对准双重曝光”降本黑科技',
    desc: '技术研发部发现用现有干式光刻结合自对准多重沉积，可显著减少关键掩膜层数并拉高良率！',
    options: [
      {
        label: '立刻拨款做工程片流片验证',
        hint: '现金 -1.6 亿，良率跃升 +4.0%！',
        apply: s => { s.cash = Number((s.cash - 1.6).toFixed(2)); s.yieldPct = clampYield(s.yieldPct + 4.0); appendLog(s, '多重曝光黑科技流片成功！整厂良率跃升 +4.0%！'); }
      },
      {
        label: '写入专利储备，暂不上量产线',
        hint: '口碑 +2',
        apply: s => { s.reputation = clampRep(s.reputation + 2); appendLog(s, '申请工艺专利储备，口碑 +2。'); }
      }
    ]
  },
  {
    id: 'ev_custom_eflash',
    category: 'tech',
    title: '特种工业客户定制高溢价嵌入式存储流片',
    desc: '一家航天/工业级芯片设计公司愿意支付极高工程流片费，委托你跑一批小批量高可靠 NOR Flash。',
    options: [
      {
        label: '抽出工程团队接下高溢价 NRE 流片单',
        hint: '现金立刻 +3.0 亿，口碑 +5',
        apply: s => { s.cash = Number((s.cash + 3.0).toFixed(2)); s.reputation = clampRep(s.reputation + 5); appendLog(s, '完成高溢价特种工程流片，净赚 +3.0 亿并获赞誉！'); }
      },
      {
        label: '婉拒小批量定制单，专注标准大产能',
        hint: '良率 +1.0%',
        apply: s => { s.yieldPct = clampYield(s.yieldPct + 1.0); appendLog(s, '专注标准量产工艺，良率微升 +1%。'); }
      }
    ]
  },
  {
    id: 'ev_rival_fire',
    category: 'tech',
    title: '竞争对手晶圆厂停产检修引发转单潮！',
    desc: '海外一座主打 40nm/55nm 存储代工的竞争晶圆厂因特气室故障停产 3 个月，大量急单涌向市场！',
    options: [
      {
        label: '火速开辟急单绿色通道加价抢单',
        hint: '未来 5 个月景气度 +14%，立刻刷出 3 份高价询盘！',
        apply: s => { s.cycleBoostMonths = 5; s.cycleBoostVal = 0.14; spawnRfqsInPlace(s, 3); appendLog(s, '承接竞品转单潮！行情 +14% 且迎来 3 份急单！'); }
      },
      {
        label: '顺便自查本厂特气安全阀防患未然',
        hint: '现金 -0.6 亿，口碑 +6，新增 1 份询盘',
        apply: s => { s.cash = Number((s.cash - 0.6).toFixed(2)); s.reputation = clampRep(s.reputation + 6); spawnRfqsInPlace(s, 1); appendLog(s, '开展全厂特气安全排查，赢得大客户安心转单。'); }
      }
    ]
  }
];

export function pickNextEvent(state: FabState, rng: () => number = Math.random): FabEvent {
  const unseen = SEMICONDUCTOR_EVENTS.filter(ev => !state.seenEventIds.includes(ev.id));
  const pool = unseen.length > 0 ? unseen : SEMICONDUCTOR_EVENTS;
  return pool[Math.floor(rng() * pool.length)];
}
