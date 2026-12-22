/**
 * AeRifvX 官网 · 全站配置化数据源
 * ---------------------------------------------------------------
 * 所有重要业务数据集中于此文件，便于后台 / 配置文件修改，无需改动组件代码。
 * 约定：
 *  - 未提供的信息一律留空字符串或 null，界面将显示「待公布」占位，不虚构内容。
 *  - 市值类数据均基于企业 Q3 数据统计，非实时行情。
 */

export const company = {
  brand: 'AeRifvX',
  fullName: 'AeRifvX 加密生态技术有限公司',
  fullNameEn: 'AeRifvX Crypto Ecosystem Technology Co., Ltd.',
  founded: '2025',
  slogan: '以区块链技术为基础，以创新为驱动，构建多元化数字生态。',
  tagline: 'BUILDING THE MULTI-DIMENSIONAL DIGITAL ECOSYSTEM',
  intro:
    'AeRifvX 加密生态技术有限公司成立于 2025 年，是一家面向全球市场的数字技术企业。公司以区块链与加密生态为根基，业务覆盖加密货币项目研发与生态建设、Web4 网络技术及生态服务、游戏辅助工具开发、AI 视频制作、企业网站开发与 APP 应用程序开发，致力于以工程能力与创新设计构建多元化的数字生态。',
  vision:
    '成为连接区块链技术与现实应用的国际化科技企业，让可信、开放、智能的数字基础设施服务于全球用户与合作伙伴。',
  philosophy: [
    {
      title: '技术为基',
      desc: '以区块链底层技术与工程化研发能力为根基，追求长期可靠的系统质量。'
    },
    {
      title: '创新驱动',
      desc: '持续探索 Web4、人工智能与数字技术的前沿方向，把创新转化为可用的产品。'
    },
    {
      title: '生态共建',
      desc: '与全球开发者、项目方与合作伙伴共建开放协作的多元数字生态。'
    }
  ]
}

/* 核心团队 */
export const team = [
  {
    name: '何开有',
    role: '总负责人',
    initial: '何',
    desc: '统筹公司整体战略规划与生态布局，主导加密生态、Web4 与数字技术业务的长期发展方向。',
    focus: ['公司战略', '生态布局', '技术方向', '全球合作']
  },
  {
    name: '陈枫',
    role: 'RA-U 项目总监',
    initial: '陈',
    desc: '负责 RA-U 项目的整体规划与执行推进，协调研发、产品与生态资源，保障项目高质量交付。',
    focus: ['RA-U 项目', '研发管理', '产品交付', '生态协调']
  },
  {
    name: '赵鹏程',
    role: '生态运营负责人',
    initial: '赵',
    desc: '负责加密生态的社区运营与生态协作推进，连接开发者、项目方与生态参与者，推动生态活动落地。',
    focus: ['生态运营', '社区共建', '合作伙伴', '活动推进']
  },
  {
    name: '杨明涛',
    role: '产品与设计负责人',
    initial: '杨',
    desc: '负责产品规划与体验设计，把技术能力转化为清晰、易用、国际化标准的数字产品。',
    focus: ['产品规划', '体验设计', '设计系统', '用户研究']
  },
  {
    name: '立罗达夫',
    role: '技术研发负责人',
    initial: '立',
    desc: '负责区块链与 Web4 方向的技术研发工作，主导底层架构设计、智能合约与工程化交付。',
    focus: ['区块链研发', '智能合约', '系统架构', '工程交付']
  }
]

/* 团队价值观（团队页） */
export const teamValues = [
  { title: '长期主义', desc: '以长期生态价值为先，不追求短期噱头，稳步交付真实价值。' },
  { title: '工程品质', desc: '以严谨的工程标准对待每一行代码与每一个项目，质量是交付的底线。' },
  { title: '开放协作', desc: '与全球开发者、项目方与合作伙伴开放协作，共建共享数字生态。' },
  { title: '创新探索', desc: '持续探索区块链、Web4 与人工智能的前沿方向，把创新转化为可用的产品。' }
]

/* 公司业务概览（首页 / 服务页共用） */
export const businesses = [
  {
    slug: 'crypto',
    index: '01',
    title: '加密货币项目研发与生态建设',
    short: '从项目研发、代币经济设计到长期生态运营的一体化能力。',
    icon: 'chain',
    link: '#/crypto'
  },
  {
    slug: 'web4',
    index: '02',
    title: 'Web4 网络技术及生态服务',
    short: '面向下一代互联网的网络架构、数字身份与生态协作服务。',
    icon: 'globe',
    link: '#/web4'
  },
  {
    slug: 'game-assist',
    index: '03',
    title: '游戏辅助工具开发',
    short: '性能优化、数据面板与效率工具，合规范围内提升游戏体验。',
    icon: 'game',
    link: '#/services/game-assist'
  },
  {
    slug: 'ai-video',
    index: '04',
    title: 'AI 视频制作',
    short: 'AI 驱动的视频创意、生成与后期一体化制作服务。',
    icon: 'video',
    link: '#/services/ai-video'
  },
  {
    slug: 'web-dev',
    index: '05',
    title: '企业网站开发',
    short: '国际化视觉标准的企业官网、品牌站与营销站点建设。',
    icon: 'window',
    link: '#/services/web-dev'
  },
  {
    slug: 'app-dev',
    index: '06',
    title: 'APP 应用程序开发',
    short: 'iOS / Android 跨端应用开发，从产品设计到上架运维。',
    icon: 'app',
    link: '#/services/app-dev'
  }
]

/* 加密生态数据（企业 Q3 数据统计，非实时行情） */
export const cryptoStats = {
  totalMarketCapCny: 3976000000, // 约 39.76 亿元人民币
  totalMarketCapLabel: '¥39.76 亿',
  statsMethod: '流通供应量 × 币价',
  statsLabel: 'Q3 数据统计',
  statsNote:
    '上述数据为企业 Q3 数据统计结果，不代表实时行情。加密资产价格波动剧烈，请以公开市场数据为准。',
  projectCountNote: '数据随项目进展更新'
}

/* 加密生态项目（每个项目独立详情页，数据不互相混合） */
export const cryptoProjects = [
  {
    slug: 'lit',
    name: 'LIT',
    logoText: 'LIT',
    tagline: 'AeRifvX 生态首个加密项目',
    status: '已发布',
    releaseDate: '2025-12-11',
    network: 'Ethereum', // 区块链网络
    contractAddress: '0x232ce3bd40fcd6f80f3d55a522d03f25df784ee2', // 仅在已提供时显示
    // 实时行情配置：按合约地址监控最新市值，前端每 1 小时自动更新
    marketFeed: {
      symbol: 'LIT',
      chainId: 'ethereum',
      contractAddress: '0x232ce3bd40fcd6f80f3d55a522d03f25df784ee2',
      refreshMs: 60 * 60 * 1000, // 每 1 小时更新一次
      usdToCny: 7.15 // 仅当数据源不提供 CNY 时用于近似换算
    },
    intro:
      'LIT 是 AeRifvX 加密生态于 2025 年 12 月 11 日发布的首个加密项目，承载着公司「以技术创新驱动生态建设」的实践起点。LIT 围绕生态协作与价值流通展开设计，后续发展规划将随项目进展逐步公开。',
    initialMarketCap: {
      valueLabel: '约 ¥2.76 万',
      note: '2025 年 12 月 11 日发布时数据（企业历史记录）'
    },
    currentMarketCap: {
      valueLabel: '约 ¥39.76 亿',
      note: '企业 Q3 数据统计，非实时数据'
    },
    milestones: [
      { date: '2025-12-11', title: 'LIT 项目正式发布', desc: '发布时市值约人民币 2.76 万元。' },
      { date: 'Q3', title: 'Q3 数据统计更新', desc: '企业 Q3 数据统计下市值约人民币 39.76 亿元（非实时）。' }
    ],
    visionTitle: '项目愿景与生态定位',
    visionCards: [
      { tag: 'ECOLOGY', title: '生态起点', desc: 'LIT 作为 AeRifvX 加密生态的首个项目，是公司从技术研究走向生态实践的第一步。' },
      { tag: 'TECHNOLOGY', title: '技术创新', desc: '以区块链技术为基础，持续探索加密技术在真实场景中的应用价值。' },
      { tag: 'LONG-TERM', title: '长期主义', desc: '不承诺投资回报，以长期生态建设与技术交付回应参与者的信任。' }
    ],
    riskNote:
      '加密资产具有高波动性与高风险性，历史数据不代表未来表现。本页面不构成任何投资建议或收益承诺，请独立判断并自行承担风险。'
  },
  {
    slug: 'minc',
    name: 'MINC',
    logoText: 'MINC',
    tagline: 'AeRifvX 加密生态第二项目 · 计划发布',
    status: '计划发布',
    releaseDate: '2026-11-27',
    network: '待公布',
    contractAddress: null,
    intro:
      'MINC 是 AeRifvX 加密生态规划中的第二枚加密生态币，计划于 2026 年 11 月 27 日发布。MINC 将围绕生态协作与价值流通场景展开设计，项目参数与生态规划将在发布时同步公开。',
    initialMarketCap: {
      valueLabel: '待公布',
      note: '项目计划发布，相关数据将于发布时公开'
    },
    currentMarketCap: {
      valueLabel: '待公布',
      note: '项目计划发布，相关数据将于发布时公开'
    },
    milestones: [
      { date: '2026-11-27', title: 'MINC 计划发布', desc: 'AeRifvX 计划于 2026 年 11 月 27 日发布 MINC 加密生态币。', highlight: true },
      { date: '发布后', title: '生态规划同步公开', desc: '项目参数、生态规划与治理框架将在发布后逐步公开。' }
    ],
    visionTitle: 'MINC 规划与生态定位',
    visionCards: [
      { tag: 'ECOLOGY', title: '生态协同', desc: 'MINC 面向 AeRifvX 加密生态的协作与流通场景规划，连接生态内多元参与者。' },
      { tag: 'CIRCULATION', title: '价值流通', desc: '围绕真实生态场景设计价值流通机制，服务加密生态的长期发展。' },
      { tag: 'OPEN', title: '开放治理', desc: '以透明、开放的治理机制推进生态共建，治理框架将在发布后逐步公开。' }
    ],
    riskNote:
      '加密资产具有高波动性与高风险性，历史数据不代表未来表现。本页面不构成任何投资建议或收益承诺，请独立判断并自行承担风险。'
  }
]

/* 我们的其他产品（站内功能入口，点击直接跳转） */
export const otherProducts = [
  {
    slug: 'stpi',
    name: 'STPI 数字服务平台',
    badge: 'DIGITAL SERVICE',
    desc: '面向数字化场景的综合服务平台：清晰的服务项目、透明的订单流程，以及人工核验后的安全交付。',
    url: 'https://zhengqing634-source.github.io/cuimop/',
    action: '直接访问',
    links: []
  },
  {
    slug: 'ppt-studio-ai',
    name: 'PPT Studio AI',
    badge: 'AI PRODUCT · PPTX',
    desc: 'AI 演示文稿创作平台：自然语言生成 PPT、深度研究、专业编辑器、AI 设计助手与在线演示播放。',
    url: './ppt-studio-ai/',
    action: '进入 AI 工作台',
    links: [
      { label: '智能工作台', to: './ppt-studio-ai/index.html#/workbench' },
      { label: '深度研究', to: './ppt-studio-ai/index.html#/research' },
      { label: '文件中心', to: './ppt-studio-ai/index.html#/files' },
      { label: '编辑器', to: './ppt-studio-ai/index.html#/workbench' }
    ]
  }
]

/* 商品价格与样式参考（加密生态页）
 * 说明：
 *  - 价格均为「参考价格」，最终成交价以正式发售渠道公布为准，不构成任何报价承诺。
 *  - 样式参考用于展示产品可选配色与设计语言，色值为屏幕近似显示。
 */
export const shopProducts = [
  {
    slug: 'lit-hoodie',
    name: 'LIT 生态联名卫衣',
    category: '生态周边',
    badge: '限量发售',
    desc: '320g 双面绒重磅卫衣，胸前 LIT 生态标识刺绣，袖口织唛点缀，宽松廓形剪裁。',
    spec: '320g 双面绒 · 刺绣标识 · S-XXL',
    price: { cny: 399, usdt: 56 },
    status: '在售',
    styles: [
      { name: '曜石黑', hex: '#14161c' },
      { name: '冰蓝银', hex: '#8fc7ff' },
      { name: '暖白', hex: '#f0ebe2' }
    ]
  },
  {
    slug: 'aerifvx-cap',
    name: 'AeRifvX 品牌棒球帽',
    category: '生态周边',
    badge: '经典款',
    desc: '六片式硬顶棒球帽，正面立体品牌标识，后段金属可调扣，日常百搭。',
    spec: '纯棉斜纹 · 可调节 · 均码',
    price: { cny: 159, usdt: 22 },
    status: '在售',
    styles: [
      { name: '曜石黑', hex: '#14161c' },
      { name: '深海蓝', hex: '#1c2c4a' }
    ]
  },
  {
    slug: 'minc-badge',
    name: 'MINC 发布纪念徽章',
    category: '纪念收藏',
    badge: '纪念款',
    desc: 'MINC 加密生态币发布纪念金属徽章，锌合金压铸 + 珐琅填色，附独立编号收藏卡。',
    spec: '锌合金 · 珐琅工艺 · 独立编号',
    price: { cny: 69, usdt: 10 },
    status: '预约中',
    styles: [
      { name: '冰蓝银', hex: '#8fc7ff' },
      { name: '香槟金', hex: '#d4af6a' }
    ]
  },
  {
    slug: 'cold-wallet',
    name: '生态联名硬件冷钱包',
    category: '数字硬件',
    badge: '安全硬件',
    desc: '离线签名硬件冷钱包联名款，支持多链资产管理，银行级安全芯片，附生态主题定制外壳。',
    spec: '安全芯片 · 多链支持 · USB-C',
    price: { cny: 899, usdt: 126 },
    status: '在售',
    styles: [
      { name: '曜石黑', hex: '#14161c' },
      { name: '冰川银', hex: '#c9d4e2' }
    ]
  },
  {
    slug: 'theme-mousepad',
    name: '生态主题桌垫',
    category: '生态周边',
    badge: '新品',
    desc: '900×400mm 超大桌垫，冰蓝粒子场视觉主题，天然橡胶底面防滑，锁边工艺。',
    spec: '900×400mm · 4mm 厚 · 锁边',
    price: { cny: 129, usdt: 18 },
    status: '在售',
    styles: [
      { name: '冰蓝粒子', hex: '#63b3f5' },
      { name: '暗夜极简', hex: '#0b0d12' }
    ]
  },
  {
    slug: 'lit-tee',
    name: 'LIT 联名 T 恤',
    category: '生态周边',
    badge: '基础款',
    desc: '260g 精梳棉重磅 T 恤，胸前 LIT 小标印花，背后生态视觉满印，直筒宽松版型。',
    spec: '260g 精梳棉 · 水印工艺 · S-XXL',
    price: { cny: 199, usdt: 28 },
    status: '在售',
    styles: [
      { name: '曜石黑', hex: '#14161c' },
      { name: '暖白', hex: '#f0ebe2' },
      { name: '冰蓝', hex: '#63b3f5' }
    ]
  },
  {
    slug: 'keycap-set',
    name: '冰蓝粒子键帽套装',
    category: '数字硬件',
    badge: '主题款',
    desc: 'PBT 五面热升华键帽，冰蓝粒子视觉主题，137 键全配列兼容，适配主流机械键盘。',
    spec: 'PBT 五面热升华 · 137 键 · MX 兼容',
    price: { cny: 259, usdt: 36 },
    status: '在售',
    styles: [
      { name: '冰蓝粒子', hex: '#63b3f5' },
      { name: '暗夜极简', hex: '#0b0d12' }
    ]
  },
  {
    slug: 'eco-gift-box',
    name: '生态收藏礼盒',
    category: '纪念收藏',
    badge: '礼盒装',
    desc: '内含纪念徽章、主题贴纸套装、独立编号收藏卡与礼盒包装，收藏与赠礼两宜。',
    spec: '徽章 + 贴纸 + 收藏卡 · 礼盒包装',
    price: { cny: 299, usdt: 42 },
    status: '预约中',
    styles: [
      { name: '香槟金', hex: '#d4af6a' },
      { name: '冰蓝银', hex: '#8fc7ff' }
    ]
  }
]

/* 样式参考：产品与周边的设计语言（色值为屏幕近似显示） */
export const shopStyleRefs = [
  {
    key: 'obsidian',
    name: '曜石黑金',
    usage: '周边服饰 / 收藏品',
    desc: '深色基底搭配金色点缀，沉稳克制，适合服饰与收藏类商品。',
    colors: ['#0b0d12', '#14161c', '#d4af6a']
  },
  {
    key: 'ice-blue',
    name: '冰蓝科技',
    usage: '硬件 / 数码配件',
    desc: '冰蓝光感与银白质感结合，呼应品牌主视觉，适合硬件与数码配件。',
    colors: ['#0b1220', '#63b3f5', '#dff1ff']
  },
  {
    key: 'warm-white',
    name: '暖白极简',
    usage: '日常服饰 / 生活周边',
    desc: '低饱和暖白基底，弱对比标识，日常穿着与生活类周边更易搭配。',
    colors: ['#f0ebe2', '#d9d2c5', '#8a8478']
  },
  {
    key: 'champagne',
    name: '香槟纪念',
    usage: '纪念款 / 限量款',
    desc: '香槟金与冷银搭配，突出纪念与限量属性，用于徽章、礼盒等纪念品类。',
    colors: ['#d4af6a', '#c9d4e2', '#3a3427']
  }
]

/* 服务参考价（技术服务，参考价格非正式报价） */
export const servicePriceRefs = [
  {
    slug: 'web-dev',
    name: '企业网站开发',
    nameEn: 'CORPORATE WEB',
    priceLabel: '¥39,800 起',
    unit: '项目',
    includes: ['品牌视觉设计', '响应式多端适配', 'SEO 与性能优化', '上线后运维支持'],
    note: '参考价起步，按页面规模与动效复杂度浮动'
  },
  {
    slug: 'app-dev',
    name: 'APP 应用程序开发',
    nameEn: 'MOBILE APP',
    priceLabel: '¥89,800 起',
    unit: '项目',
    includes: ['产品原型与 UI/UX', 'iOS / Android 双端', '后端与 API 服务', '商店上架支持'],
    note: '参考价起步，按功能模块数量浮动'
  },
  {
    slug: 'ai-video',
    name: 'AI 视频制作',
    nameEn: 'AI VIDEO',
    priceLabel: '¥9,800 起',
    unit: '支',
    includes: ['AI 脚本与分镜', '画面生成与后期', '配音与调色', '多平台适配版本'],
    note: '参考价起步，按片长与语言版本浮动'
  },
  {
    slug: 'game-assist',
    name: '游戏辅助工具开发',
    nameEn: 'GAME TOOL',
    priceLabel: '¥29,800 起',
    unit: '项目',
    includes: ['需求与合规评估', '数据面板 / 效率工具', '性能优化组件', '源码与文档交付'],
    note: '参考价起步，按工具链复杂度浮动'
  }
]

/* 企业发展时间轴 */
export const timeline = [
  {
    date: '2025',
    title: 'AeRifvX 品牌创立',
    desc: 'AeRifvX 加密生态技术有限公司成立，确立「区块链为基、创新驱动」的多元化数字生态战略。'
  },
  {
    date: '2025-12-11',
    title: '发布 LIT 项目',
    desc: '生态首个加密项目 LIT 发布，发布时市值约人民币 2.76 万元，开启 AeRifvX 加密生态建设序幕。',
    highlight: true
  },
  {
    date: '2026-11-27',
    title: '计划发布 MINC 加密生态币',
    desc: '加密生态第二项目 MINC 计划发布，AeRifvX 加密生态进入多元化布局阶段。',
    highlight: true
  }
]

/* 公告中心（可由后台持续追加） */
export const announcements = [
  {
    id: 'team-and-shop-update',
    title: '关于核心团队扩充与生态商品参考价目上线的公告',
    category: '企业公告',
    date: '2026-12-15',
    summary: '核心团队新增三位负责人，加密生态页上线商品价格与样式参考、技术服务参考价目。',
    body: [
      '为持续推进加密生态建设与数字技术服务，AeRifvX 核心团队新增三位负责人：赵鹏程任生态运营负责人，负责加密生态的社区运营与生态协作推进；杨明涛任产品与设计负责人，负责产品规划与体验设计；立罗达夫任技术研发负责人，负责区块链与 Web4 方向的技术研发。何开有、陈枫两位负责人的职责分工保持不变。',
      '与此同时，官方网站加密生态页新增「商品价格与样式参考」版块，展示生态周边、纪念收藏与数字硬件商品的参考价格与可选样式，并提供技术服务参考价目，便于合作伙伴快速了解服务范围。',
      '需特别说明：所有商品价格与服务价格均为参考价格，不构成任何报价承诺，最终价格以正式发售渠道与正式报价为准。',
      '感谢全球生态参与者与合作伙伴一直以来的关注与支持。'
    ]
  },
  {
    id: 'minc-launch-notice',
    title: '关于计划发布 MINC 加密生态币的通知',
    category: '项目动态',
    date: '2026-11-27',
    summary: 'AeRifvX 计划于 2026 年 11 月 27 日发布加密生态第二项目 MINC。',
    body: [
      'AeRifvX 加密生态技术有限公司现正式通知：公司计划于 2026 年 11 月 27 日发布加密生态第二项目 —— MINC 加密生态币。',
      'MINC 将围绕生态协作与价值流通场景展开设计，是 AeRifvX 加密生态多元化布局的重要一步。项目参数、生态规划与相关数据将在发布时同步公开。',
      '在项目正式发布之前，所有与 MINC 相关的市场数据均为「待公布」状态，我们不会以任何形式提前披露未公开数据。',
      '感谢全球加密生态参与者一直以来的关注与支持。',
      '风险提示：加密资产价格波动剧烈，历史数据不代表未来表现，本公告不构成任何投资建议。'
    ]
  },
  {
    id: 'website-launch',
    title: 'AeRifvX 官方网站正式上线公告',
    category: '企业公告',
    date: '2026-11-27',
    summary: 'AeRifvX 官方网站正式上线，全面展示加密生态、Web4 技术与技术服务体系。',
    body: [
      'AeRifvX 官方网站于 2026 年 11 月 27 日正式上线。',
      '网站全面展示 AeRifvX 的加密生态项目（LIT、MINC）、Web4 技术中心、四大技术服务体系、核心团队与企业公告，并支持深浅主题切换、公告搜索与合作申请等交互功能。',
      '欢迎全球用户、投资者与合作伙伴访问了解，并通过网站联系邮箱与我们交流。'
    ]
  },
  {
    id: 'team-appointment',
    title: '关于核心团队架构的公告',
    category: '企业公告',
    date: '2026-11-27',
    summary: '何开有任总负责人，陈枫任 RA-U 项目总监，强化公司战略与项目执行力。',
    body: [
      '为持续提升公司战略执行力与项目交付质量，AeRifvX 现公布核心团队架构：何开有担任总负责人，统筹公司整体战略规划与生态布局；陈枫担任 RA-U 项目总监，负责 RA-U 项目的整体规划与执行推进。',
      '核心团队将带领 AeRifvX 在加密生态、Web4 技术与数字技术服务方向持续投入，为全球客户与合作伙伴交付更高质量的产品与服务。',
      '更多团队信息请查阅企业介绍页面。'
    ]
  },
  {
    id: 'service-upgrade',
    title: '关于技术服务业务升级的公告',
    category: '企业公告',
    date: '2026-07-15',
    summary: '游戏辅助工具、AI 视频制作、企业网站开发与 APP 开发四大服务全面升级。',
    body: [
      '为持续提升交付质量与服务体验，AeRifvX 对四大技术服务进行全流程升级。',
      '升级内容包括：项目需求评估标准化、里程碑化排期管理、源码与文档交付规范化、上线后运维支持体系化。游戏辅助工具业务继续坚持合规开发边界；AI 视频制作业务引入工业化制作流程。',
      '欢迎新老客户通过联系邮箱咨询升级后的服务方案。'
    ]
  },
  {
    id: 'q3-stats',
    title: '关于 Q3 数据统计的说明',
    category: '企业公告',
    date: '2026-10-20',
    summary: '公司加密生态项目 Q3 数据统计结果发布，合计市值约人民币 39.76 亿元。',
    body: [
      'AeRifvX 现公布加密生态项目 Q3 数据统计结果：旗下加密项目市值合计约人民币 39.76 亿元（统计方式：流通供应量 × 币价）。',
      '该数据为企业 Q3 数据统计结果，统计周期为 2026 年 Q3，不代表实时行情。加密资产价格波动剧烈，请以公开市场数据为准。',
      'LIT 项目自 2025 年 12 月 11 日发布以来持续运营，Q3 数据统计市值约人民币 39.76 亿元，发布时数据为约人民币 2.76 万元。',
      '风险提示：历史数据不代表未来表现，本公告不构成任何投资建议或收益承诺。'
    ]
  },
  {
    id: 'web4-progress',
    title: 'Web4 技术研发进展通报',
    category: '技术研究',
    date: '2026-08-15',
    summary: 'Web4 网络架构研究进入协议与工具链阶段，开发者工具链研发启动。',
    body: [
      'AeRifvX 技术团队 Web4 研发进展顺利：网络架构与共识机制的基础研究已完成，研发工作正式进入「协议与工具链」阶段。',
      '当前重点方向包括：开发者工具链与 SDK 建设、跨链互操作协议设计、数字身份体系原型开发。相关成果将随研发进度在 Web4 技术中心页面持续更新。',
      '我们欢迎全球开发者与项目方关注 AeRifvX 的 Web4 技术进展，并通过联系邮箱与我们交流。'
    ]
  },
  {
    id: 'lit-launch',
    title: 'LIT 项目正式发布公告',
    category: '项目动态',
    date: '2025-12-11',
    summary: 'AeRifvX 加密生态首个项目 LIT 于 2025 年 12 月 11 日正式发布。',
    body: [
      'AeRifvX 加密生态技术有限公司正式宣布：加密生态首个项目 LIT 于 2025 年 12 月 11 日发布。',
      'LIT 项目发布时市值约为人民币 2.76 万元（企业历史记录）。企业 Q3 数据统计下市值约为人民币 39.76 亿元，该数据非实时行情。',
      '感谢全球加密生态参与者与投资者一直以来的支持。AeRifvX 将继续坚持技术创新与生态建设，持续探索区块链技术的应用价值。',
      '风险提示：加密资产价格波动剧烈，历史数据不代表未来表现，本公告不构成任何投资建议。'
    ]
  },
  {
    id: 'brand-founding',
    title: 'AeRifvX 品牌创立公告',
    category: '企业公告',
    date: '2025-01-01',
    summary: 'AeRifvX 加密生态技术有限公司于 2025 年正式创立，聚焦区块链与数字技术服务。',
    body: [
      'AeRifvX 加密生态技术有限公司于 2025 年正式创立。',
      '公司以区块链技术为基础，以创新为驱动，业务覆盖加密货币项目研发与生态建设、Web4 网络技术及生态服务、游戏辅助工具开发、AI 视频制作、企业网站开发与 APP 应用程序开发。',
      '我们将以国际化的技术标准与设计语言，持续为全球客户与合作伙伴交付高质量的数字产品与服务。'
    ]
  },
  {
    id: 'web4-research',
    title: 'Web4 技术研发方向说明',
    category: '技术研究',
    date: '2025-06-01',
    summary: 'AeRifvX 公布 Web4 网络技术研究方向，覆盖网络架构、数字身份与智能化应用。',
    body: [
      'AeRifvX 技术团队公布 Web4 研究与开发方向，重点覆盖去中心化网络架构、数字身份体系、智能化技术应用与数字生态协作机制。',
      'Web4 是 AeRifvX 长期技术战略的重要组成部分。相关技术成果将随研发进度在技术中心页面持续更新。'
    ]
  }
]

/* 技术服务（四个独立业务） */
export const services = [
  {
    slug: 'game-assist',
    name: '游戏辅助工具开发',
    nameEn: 'GAME TOOL ENGINEERING',
    icon: 'game',
    lead: '在合规前提下，为游戏玩家与发行团队打造性能优化、数据面板与效率工具。',
    intro:
      'AeRifvX 提供面向游戏场景的辅助工具研发服务，覆盖数据采集与可视化面板、操作效率工具、性能优化组件等。我们坚持合规开发边界，所有工具均在游戏许可与法律规范范围内使用。',
    capabilities: [
      '实时数据面板与战绩分析系统',
      '性能监控、帧率与延迟优化组件',
      '自动化效率工具与宏脚本框架（合规场景）',
      '跨平台工具链：Windows / macOS / 移动端',
      '反作弊兼容设计与安全审计'
    ],
    process: [
      { step: '01', title: '需求评估', desc: '明确使用场景与合规边界，输出可行性评估。' },
      { step: '02', title: '方案设计', desc: '确定技术栈、数据接口与交互原型。' },
      { step: '03', title: '开发联调', desc: '模块化开发、接口联调与性能压测。' },
      { step: '04', title: '交付维护', desc: '交付源码与文档，提供持续版本维护。' }
    ],
    cases: [
      { title: '电竞数据面板', desc: '为战队提供的实时数据可视化与复盘系统。', tag: '数据分析' },
      { title: '性能优化组件', desc: '帧率与网络延迟优化模块，平均延迟降低可感知。', tag: '性能' },
      { title: '效率工具集', desc: '面向内容创作者的批量操作与自动化效率工具。', tag: '效率' }
    ]
  },
  {
    slug: 'ai-video',
    name: 'AI 视频制作',
    nameEn: 'AI VIDEO PRODUCTION',
    icon: 'video',
    lead: '从创意脚本到成片交付，AI 驱动的视频内容工业化制作。',
    intro:
      'AeRifvX 的 AI 视频制作服务融合生成式 AI 与专业后期流程，覆盖品牌宣传片、产品演示、社交媒体短视频与动画内容。我们以工业化流程保证交付质量与效率。',
    capabilities: [
      'AI 分镜脚本与创意策划',
      'AI 生成画面、动画与视觉特效',
      '专业剪辑、调色与声音设计',
      '多语言字幕与本地化版本交付',
      '4K 高码率成片与多平台适配版本'
    ],
    process: [
      { step: '01', title: '创意沟通', desc: '明确目标受众、传播场景与品牌调性。' },
      { step: '02', title: '脚本分镜', desc: 'AI 辅助生成脚本与分镜，人工审核定稿。' },
      { step: '03', title: '制作合成', desc: 'AI 生成 + 专业后期合成、配音与调色。' },
      { step: '04', title: '成片交付', desc: '多版本成片交付与投放适配建议。' }
    ],
    cases: [
      { title: '品牌宣传片', desc: '科技企业品牌视觉影片，全片 AI 辅助生成。', tag: '品牌' },
      { title: '产品演示动画', desc: 'SaaS 产品功能演示动画，多语言版本交付。', tag: '产品' },
      { title: '社交短视频系列', desc: '批量生成的系列化短视频内容。', tag: '内容' }
    ]
  },
  {
    slug: 'web-dev',
    name: '企业网站开发',
    nameEn: 'CORPORATE WEB DEVELOPMENT',
    icon: 'window',
    lead: '以国际化设计语言打造企业官网、品牌站与营销站点。',
    intro:
      'AeRifvX 提供高端企业网站与品牌数字体验的全流程开发服务，从视觉设计、前端工程到内容管理与 SEO 优化，帮助企业在数字世界建立可信、专业、国际化的第一印象。',
    capabilities: [
      '品牌官网 / 营销站 / 活动站设计开发',
      '响应式工程：桌面、平板、移动端全适配',
      '动效设计与高性能渲染优化',
      'SEO 架构、多语言与内容管理集成',
      '可访问性（无障碍）与性能评分优化'
    ],
    process: [
      { step: '01', title: '品牌调研', desc: '梳理品牌定位、竞品与目标受众。' },
      { step: '02', title: '视觉设计', desc: '输出设计语言、页面视觉与动效规范。' },
      { step: '03', title: '开发上线', desc: '组件化开发、内容接入与多端测试。' },
      { step: '04', title: '运营支持', desc: '上线后数据分析、迭代与运维支持。' }
    ],
    cases: [
      { title: '科技企业官网', desc: '深浅双主题、全动效的国际化品牌官网。', tag: '品牌' },
      { title: '加密项目门户', desc: '项目展示、数据概览与公告系统一体化门户。', tag: 'Web3' },
      { title: '产品营销站', desc: '高转化率的产品落地页与营销活动站。', tag: '营销' }
    ]
  },
  {
    slug: 'app-dev',
    name: 'APP 应用程序开发',
    nameEn: 'MOBILE APP DEVELOPMENT',
    icon: 'app',
    lead: '从产品设计到上架运维，交付高质量的 iOS 与 Android 应用。',
    intro:
      'AeRifvX 提供移动应用全流程研发服务，覆盖产品原型、UI/UX 设计、跨端开发、后端服务与应用商店上架。我们以工程化标准交付稳定、流畅、可扩展的应用产品。',
    capabilities: [
      'iOS / Android 原生与跨端开发',
      '产品原型、UI/UX 设计与设计系统',
      '后端服务、API 网关与数据架构',
      '推送、支付、地图等外部能力集成',
      '应用商店上架、灰度发布与运维监控'
    ],
    process: [
      { step: '01', title: '产品定义', desc: '需求拆解、原型设计与技术选型。' },
      { step: '02', title: '设计开发', desc: '设计系统搭建与迭代式开发。' },
      { step: '03', title: '测试上线', desc: '多机型测试、性能调优与商店上架。' },
      { step: '04', title: '持续迭代', desc: '数据驱动的版本迭代与运维保障。' }
    ],
    cases: [
      { title: '数字资产管理应用', desc: '多链资产查看与提醒的移动应用。', tag: '金融' },
      { title: '内容社区 APP', desc: '内容流、互动与创作者工具一体化社区应用。', tag: '社区' },
      { title: '企业效率工具', desc: '面向企业内部的流程与协作移动应用。', tag: '企业' }
    ]
  }
]

/* Web4 技术中心 */
export const web4 = {
  hero: '面向下一代互联网的开放技术架构',
  pillars: [
    {
      title: 'Web4 技术理念',
      desc: '从「可读、可写、可拥有」走向「可协同」的智能网络，让价值、身份与智能体在可信底座上自由协作。'
    },
    {
      title: '区块链网络架构',
      desc: '多层网络架构设计，覆盖共识层、执行层、数据可用性层与跨链互操作协议。'
    },
    {
      title: '数字生态协作',
      desc: '以开放协议连接开发者、项目方与用户，共建共享的生态协作与激励机制。'
    },
    {
      title: '智能化技术应用',
      desc: '将 AI 智能体与链上基础设施结合，探索自动化协作、智能合约生成与数据智能。'
    }
  ],
  /** 网络架构分层（可交互展开） */
  layers: [
    {
      id: 'l4',
      code: 'L4 · APPLICATION',
      title: '应用与生态层',
      desc: '面向真实场景的 DApp、智能体与生态服务。',
      detail: ['去中心化应用运行时', 'AI 智能体协作框架', '生态激励与治理工具', '开发者 SDK 与 API 网关']
    },
    {
      id: 'l3',
      code: 'L3 · INTEROP',
      title: '跨链互操作层',
      desc: '跨链消息、资产桥与多链路由协议。',
      detail: ['跨链消息传递协议', '资产桥与流动性路由', '多链身份映射', '互操作安全审计']
    },
    {
      id: 'l2',
      code: 'L2 · EXECUTION',
      title: '执行与计算层',
      desc: '高性能执行环境、Rollup 与计算分片。',
      detail: ['高性能虚拟机执行环境', 'Rollup 扩容方案', '计算分片与并行执行', '零知识证明加速']
    },
    {
      id: 'l1',
      code: 'L1 · CONSENSUS',
      title: '共识与数据层',
      desc: '共识机制、数据可用性与安全基座。',
      detail: ['BFT / PoS 混合共识', '数据可用性采样', '密码学安全基座', '网络层抗攻击设计']
    }
  ],
  roadmap: [
    { phase: '阶段一', title: '基础设施研究', desc: '网络架构、共识机制与数字身份体系研究。' },
    { phase: '阶段二', title: '协议与工具链', desc: '开发者工具链、SDK 与协议标准化建设。' },
    { phase: '阶段三', title: '生态应用落地', desc: '面向真实场景的 Web4 应用与生态服务上线。' },
    { phase: '阶段四', title: '全球生态协作', desc: '与全球伙伴共建跨域、跨链的开放数字生态。' }
  ]
}

/* 加密生态常见问题（Q3 数据统计与风险） */
export const cryptoFaq = [
  {
    q: 'Q3 数据统计是如何得出的？',
    a: 'Q3 数据统计基于「流通供应量 × 币价」计算，由企业按季度汇总，统计周期为 2026 年 Q3。该数据不代表实时行情，请以公开市场数据为准。'
  },
  {
    q: '历史市值数据是否代表未来收益？',
    a: '不代表。加密资产价格波动剧烈，历史数据仅反映过去某一时间点的结果，不构成任何投资建议或收益承诺。AeRifvX 不承诺任何投资回报。'
  },
  {
    q: '为什么部分项目信息显示「待公布」？',
    a: '区块链网络、合约地址等信息在企业正式提供并确认之前，我们不做虚构填充，统一显示「待公布」。信息确认后将在项目详情页及时更新。'
  },
  {
    q: 'MINC 什么时候发布？',
    a: 'MINC 加密生态币计划于 2026 年 11 月 27 日发布。项目参数与生态规划将在发布时同步公开，发布前所有相关数据均为「待公布」状态。'
  },
  {
    q: 'LIT 与 MINC 的数据会混在一起展示吗？',
    a: '不会。每个项目拥有独立的详情页与独立的数据展示，项目数据互不混合，便于清晰了解每个项目的真实情况。'
  },
  {
    q: '如何获取项目的最新动态？',
    a: '可通过「公告中心」查看企业公告与项目动态，或通过「联系我们」页面的邮箱与我们取得联系。'
  }
]

/* 技术服务常见问题 */
export const servicesFaq = [
  {
    q: '一个项目的开发周期一般多久？',
    a: '取决于项目规模与复杂度。中小型工具类项目通常 2-6 周，企业级网站 4-10 周，APP 应用 8-16 周。需求评估阶段会给出明确的排期与里程碑。'
  },
  {
    q: '是否提供源码与后期维护？',
    a: '提供。所有项目交付完整源码、文档与部署说明，并提供版本维护与技术支持服务，无黑盒锁定。'
  },
  {
    q: '如何开始合作？',
    a: '通过「联系我们」页面填写合作申请表单，或直接发送邮件说明需求。我们会安排对应领域工程师在 1-2 个工作日内与您对接。'
  },
  {
    q: '游戏辅助工具开发的合规边界是什么？',
    a: '所有工具均在游戏许可协议与法律规范范围内开发与使用，包含反作弊兼容设计。涉及破坏游戏公平性的需求我们不承接。'
  },
  {
    q: '可以只做项目中的某一个环节吗？',
    a: '可以。设计、开发、测试、后期维护等环节均支持单独承接，我们会根据您的实际需求组合服务内容。'
  },
  {
    q: '费用如何计算？',
    a: '根据项目范围、技术难度与工期综合评估，需求评估阶段会提供清晰的报价明细，无隐藏费用。具体可通过联系邮箱沟通。'
  }
]

/* 企业与团队常见问题 */
export const aboutFaq = [
  {
    q: 'AeRifvX 是一家什么样的公司？',
    a: 'AeRifvX 加密生态技术有限公司成立于 2025 年，是一家以区块链与加密生态为根基的数字技术企业，业务覆盖加密生态、Web4、人工智能与数字技术服务。'
  },
  {
    q: '公司的核心团队由谁负责？',
    a: '何开有担任总负责人，统筹公司整体战略规划与生态布局；陈枫担任 RA-U 项目总监，负责 RA-U 项目的整体规划与执行推进。'
  },
  {
    q: '公司未来的发展方向是什么？',
    a: '以区块链技术为基础，持续推进加密生态建设与 Web4 技术研发，同时以 AI 视频、企业网站与 APP 开发等数字技术服务连接全球客户，构建多元化数字生态。'
  },
  {
    q: '如何与 AeRifvX 建立合作？',
    a: '欢迎通过「联系我们」页面的邮箱与合作申请表单与我们取得联系，覆盖商务合作、技术服务咨询与项目合作等多种合作方式。'
  }
]

/* 联系方式：未提供的渠道使用可配置占位字段，不做虚构 */
export const contact = {
  /** 已提供的联系邮箱（点击可复制 / mailto） */
  emails: [
    { id: 'mail-1', address: 'visionquestion@outlook.com' },
    { id: 'mail-2', address: '2864182130@qq.com' }
  ],
  email: '', // 备用单邮箱字段（留空时界面使用 emails 列表）
  emailPlaceholder: '待公布',
  address: '区块链网络公司',
  addressPlaceholder: '待公布',
  phone: '',
  phonePlaceholder: '待公布',
  /** 若配置真实接口地址，表单将 POST 至该地址；留空则为前端演示模式 */
  formEndpoint: '',
  cooperationTypes: ['商务合作', '技术服务咨询', '项目合作', '媒体与品牌', '其他']
}

/* 全球化愿景 */
export const globalVision = {
  title: '全球化发展愿景',
  points: [
    { k: 'GLOBAL', v: '面向全球市场提供技术与生态服务' },
    { k: 'OPEN', v: '以开放协议与标准参与国际协作' },
    { k: 'TRUST', v: '以工程质量与透明沟通建立长期信任' }
  ]
}

export const footerLinks = [
  {
    group: '探索',
    links: [
      { label: '首页', to: '/' },
      { label: '加密生态', to: '/crypto' },
      { label: 'Web4 技术中心', to: '/web4' }
    ]
  },
  {
    group: '服务',
    links: [
      { label: '游戏辅助开发', to: '/services/game-assist' },
      { label: 'AI 视频制作', to: '/services/ai-video' },
      { label: '企业网站开发', to: '/services/web-dev' },
      { label: 'APP 应用开发', to: '/services/app-dev' }
    ]
  },
  {
    group: '其他产品',
    links: [
      { label: 'STPI 数字服务平台', to: 'https://zhengqing634-source.github.io/cuimop/' },
      { label: 'PPT Studio AI', to: './ppt-studio-ai/' },
      { label: '商品与价格参考', to: '/shop' }
    ]
  },
  {
    group: '公司',
    links: [
      { label: '企业介绍', to: '/about' },
      { label: '核心团队', to: '/team' },
      { label: '公告中心', to: '/news' },
      { label: '联系我们', to: '/contact' }
    ]
  }
]
