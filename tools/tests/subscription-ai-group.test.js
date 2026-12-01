'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '../..');
const TARGETS = [
  { file: 'Mihomo内核系/Clash Party/ClashParty(mihomo-smart).js', regionType: 'smart' },
  { file: 'Mihomo内核系/Clash Party/ClashParty(mihomo).js', regionType: 'url-test' },
  { file: 'Mihomo内核系/FlClash/FlClash(mihomo).js', regionType: 'url-test' },
];
const BUSINESS_DEFAULTS = [
  ['🤖 AI 服务', 'AI专属'], ['🧠 Anthropic 服务', 'AI专属(手动)'], ['✨ Gemini 服务', 'AI专属'],
  ['💰 加密货币', '🇭🇰 香港节点'], ['🏦 金融支付', 'DIRECT'],
  ['💬 即时通讯', '🇭🇰 香港节点'], ['📱 社交媒体', '🇯🇵 日韩节点'],
  ['🧑‍💼 会议协作', 'DIRECT'], ['📺 国内流媒体', 'DIRECT'],
  ['🎵 TikTok', '🇸🇬 狮城节点'], ['🎥 Netflix', '🇺🇸 美国节点'],
  ['🎬 Disney+', '🇺🇸 美国节点'], ['📡 HBO/Max', '🇺🇸 美国节点'],
  ['📺 Hulu', '🇺🇸 美国节点'], ['🎬 Prime Video', '🇺🇸 美国节点'],
  ['📹 YouTube', '🇺🇸 美国节点'], ['🎵 音乐流媒体', '🇺🇸 美国节点'],
  ['🇭🇰 香港流媒体', '🇭🇰 香港节点'], ['🇹🇼 台湾流媒体', '🇹🇼 台湾节点'],
  ['🇯🇵 日韩流媒体', '🇯🇵 日韩节点'], ['🇪🇺 欧洲流媒体', '🇪🇺 欧洲节点'],
  ['🌐 其他国外流媒体', '🌍 全球节点'], ['🕹️ 国内游戏', 'DIRECT'],
  ['🎮 国外游戏', '🇯🇵 日韩节点'], ['🔍 Google 服务', 'AI专属'],
  ['🔧 工具与服务', '🌍 全球节点'], ['Ⓜ️ 微软服务', '🌍 全球节点'],
  ['🍎 苹果服务', 'DIRECT'], ['📥 下载更新', '🌍 全球节点'],
  ['🛰️ BT/PT Tracker', 'REJECT'], ['🏠 国内网站', 'DIRECT'],
  ['🚫 受限网站', '🌍 全球节点'], ['🌐 国外网站', '🌍 全球节点'],
  ['🐟 漏网之鱼', '🌍 全球节点'], ['🛑 广告拦截', 'REJECT'],
];
const ANTHROPIC_RULES = [
  'DOMAIN-SUFFIX,anthropic.com,🧠 Anthropic 服务',
  'DOMAIN-SUFFIX,claude.ai,🧠 Anthropic 服务',
  'DOMAIN-SUFFIX,claude.com,🧠 Anthropic 服务',
  'DOMAIN-SUFFIX,claudeusercontent.com,🧠 Anthropic 服务',
  'DOMAIN-SUFFIX,claude.app,🧠 Anthropic 服务',
  'DOMAIN-SUFFIX,claude.new,🧠 Anthropic 服务',
  'DOMAIN-SUFFIX,claude.site,🧠 Anthropic 服务',
  'DOMAIN-SUFFIX,claude.dev,🧠 Anthropic 服务',
  'PROCESS-NAME,Claude,🧠 Anthropic 服务',
  'PROCESS-NAME,Claude Helper,🧠 Anthropic 服务',
  'PROCESS-NAME,Claude Helper (Renderer),🧠 Anthropic 服务',
  'PROCESS-NAME,Claude.exe,🧠 Anthropic 服务',
  'PROCESS-NAME,claude,🧠 Anthropic 服务',
  'PROCESS-NAME,claude.exe,🧠 Anthropic 服务',
];

function load(file) {
  const errors = [];
  const context = vm.createContext({ console: {
    log() {}, warn() {}, error(...args) { errors.push(args); },
  } });
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { timeout: 3000 });
  return (config) => {
    const result = context.main(config);
    assert.equal(errors.length, 0, 'overwrite must complete without caught errors');
    return result;
  };
}

function proxy(name, privateNode = false) {
  return privateNode
    ? { name, type: 'vless', server: 'jms.example.invalid', port: 443,
      uuid: '00000000-0000-4000-8000-000000000001', tls: true,
      'reality-opts': { 'public-key': 'test-only', 'short-id': '0011223344556677' } }
    : { name, type: 'ss', server: 'public.example.invalid', port: 443,
      cipher: 'aes-128-gcm', password: 'fixture-only' };
}

function fixture(aiNames) {
  const proxies = [
    proxy('HK 01 Node'), proxy('TW 01 Node'), proxy('SG 01 Node'),
    proxy('JP 01 Node'), proxy('US 01 Node'), proxy('DE Frankfurt Node'),
    proxy('JMS US 01', true), proxy('JMS Home 02', true),
  ];
  const groups = Array.isArray(aiNames) ? [{ name: 'AI专属', type: 'select', proxies: aiNames.slice() }] : [];
  return { proxies, 'proxy-groups': groups, rules: ['MATCH,DIRECT'], 'rule-providers': {} };
}

function assertValidGroups(config) {
  const groups = config['proxy-groups'];
  const valid = new Set(['DIRECT', 'REJECT', ...config.proxies.map((item) => item.name), ...groups.map((item) => item.name)]);
  for (const group of groups) {
    assert.ok(group.proxies.length > 0, `${group.name} must have a usable fallback`);
    for (const member of group.proxies) assert.ok(valid.has(member), `${group.name}: missing ${member}`);
  }
}

for (const target of TARGETS) {
  test(`${target.file}: Sub-Store AI nodes are preserved, isolated, and business groups keep suitable defaults`, () => {
    const run = load(target.file);
    const input = fixture(['JMS US 01', 'missing node', 'JMS Home 02', 'JMS US 01', 'DIRECT', null]);
    const proxiesRef = input.proxies;
    const rulesRef = input.rules;
    const groupsRef = input['proxy-groups'];

    for (let round = 0; round < 2; round++) {
      const output = run(input);
      assertValidGroups(output);
      assert.equal(output.proxies, proxiesRef);
      const toDeskDirectIndex = output.rules.indexOf('DOMAIN-SUFFIX,todesk.com,DIRECT');
      const firstFusedRuleIndex = output.rules.findIndex((rule) => rule.startsWith('RULE-SET,scki-fused-'));
      assert.ok(toDeskDirectIndex >= 0, 'the personal ToDesk DIRECT overlay must be retained');
      assert.ok(toDeskDirectIndex < firstFusedRuleIndex, 'ToDesk must bypass broad fused rules');
      const aiGroup = output['proxy-groups'].find((group) => group.name === 'AI专属');
      assert.ok(aiGroup);
      assert.equal(aiGroup.type, target.regionType);
      assert.deepEqual(Array.from(aiGroup.proxies), ['JMS US 01', 'JMS Home 02']);

      for (const group of output['proxy-groups']) {
        if (group.type === target.regionType && group.name !== 'AI专属') {
          assert.ok(!group.proxies.includes('JMS US 01'), `${group.name}: JMS node leaked into a region group`);
          assert.ok(!group.proxies.includes('JMS Home 02'), `${group.name}: JMS node leaked into a region group`);
        }
        if (group.type === 'select' && group.name !== 'AI专属(手动)') assert.ok(group.proxies.includes('AI专属'), `${group.name}: AI group missing`);
      }
      for (const [name, first] of BUSINESS_DEFAULTS) {
        const group = output['proxy-groups'].find((item) => item.name === name);
        assert.ok(group, `missing business group ${name}`);
        assert.equal(group.proxies[0], first, `${name} default`);
      }
      const manualAiGroup = output['proxy-groups'].find((group) => group.name === 'AI专属(手动)');
      assert.ok(manualAiGroup);
      assert.equal(manualAiGroup.type, 'select');
      assert.deepEqual(Array.from(manualAiGroup.proxies), ['JMS US 01', 'JMS Home 02']);
      for (const group of output['proxy-groups'].filter((item) => BUSINESS_DEFAULTS.some(([name]) => name === item.name))) {
        assert.ok(group.proxies.includes('AI专属'), `${group.name}: Smart AI candidate missing`);
        assert.ok(group.proxies.includes('AI专属(手动)'), `${group.name}: manual AI candidate missing`);
      }
      assert.deepEqual(output.rules.filter((rule) => rule.endsWith(',🧠 Anthropic 服务')), ANTHROPIC_RULES);
      const firstAnthropicRule = output.rules.indexOf(ANTHROPIC_RULES[0]);
      const firstFusedRule = output.rules.findIndex((rule) => String(rule).startsWith('RULE-SET,scki-fused-'));
      assert.ok(firstAnthropicRule !== -1 && firstAnthropicRule < firstFusedRule, 'Anthropic rules precede fused rule sets');
      if (target.file.startsWith('Mihomo内核系/FlClash/')) {
        assert.equal(output.rules, rulesRef, 'FlClash must preserve rule array identity');
        assert.equal(output['proxy-groups'], groupsRef, 'FlClash must preserve group array identity');
      }
    }
  });

  test(`${target.file}: an explicit five-node pool includes Hysteria2 without a JMS name`, () => {
    const run = load(target.file);
    const input = fixture();
    const aiNames = ['JMS LA c33s2', 'JMS LA c33s3', 'JMS LA c33s4', 'JMS LA c33s5', 'NY-HY2-Example'];
    input.proxies = input.proxies.filter((item) => !item.name.startsWith('JMS'));
    input.proxies.push(...aiNames.slice(0, 4).map((name) => proxy(name, true)), {
      name: aiNames[4], type: 'hysteria2', server: '2001:db8::1', port: 8443,
      password: 'fixture-only', sni: 'tls.example.invalid', 'skip-cert-verify': true, udp: true,
    });
    // The explicit pool must survive replacement of the other subscription groups.
    input['proxy-groups'].push(
      { name: 'AI专属', type: 'select', proxies: aiNames.slice() },
      { name: '🚀 节点选择', type: 'select', proxies: ['🚀 手动切换', 'DIRECT'] },
      { name: '🚀 手动切换', type: 'select', proxies: input.proxies.map((item) => item.name) },
      { name: '💬 AI 服务', type: 'select', proxies: ['🚀 节点选择', 'DIRECT'] },
    );
    const proxiesRef = input.proxies;
    const rulesRef = input.rules;
    const groupsRef = input['proxy-groups'];
    for (let round = 0; round < 2; round++) {
      const output = run(input);
      assertValidGroups(output);
      assert.equal(output.proxies, proxiesRef);
      const aiGroups = output['proxy-groups'].filter((group) => group.name === 'AI专属');
      assert.equal(aiGroups.length, 1);
      assert.equal(aiGroups[0].type, target.regionType);
      assert.deepEqual(Array.from(aiGroups[0].proxies), aiNames);
      const expectedAiDisplayOrder = [
        '🤖 AI 服务',
        '✨ Gemini 服务',
        '🔍 Google 服务',
        '🧠 Anthropic 服务',
        '🌍 全球节点',
        '🌍 全球节点（AI排除港台澳俄）',
        '🏡 全球家宽（AI排除港台澳俄）',
        'AI专属',
        'AI专属(手动)',
      ].filter((name) => output['proxy-groups'].some((group) => group.name === name));
      assert.equal(
        output['proxy-groups']
          .filter((group) => expectedAiDisplayOrder.includes(group.name))
          .map((group) => group.name)
          .join('\u0000'),
        expectedAiDisplayOrder.join('\u0000'),
        'AI-related groups stay together in the convenient display order',
      );
      for (const group of output['proxy-groups']) {
        if (group.name !== 'AI专属' && group.name !== 'AI专属(手动)') {
          for (const name of aiNames) assert.ok(!group.proxies.includes(name), `${group.name}: AI-exclusive node leaked`);
        }
      }
      for (const [name, first] of BUSINESS_DEFAULTS) {
        const group = output['proxy-groups'].find((item) => item.name === name);
        assert.equal(group.proxies[0], first, `${name} default`);
        assert.ok(group.proxies.includes('AI专属'), `${name}: AI candidate missing`);
        assert.ok(group.proxies.includes('AI专属(手动)'), `${name}: manual AI candidate missing`);
      }
      const manualAiGroup = output['proxy-groups'].find((group) => group.name === 'AI专属(手动)');
      assert.equal(manualAiGroup.type, 'select');
      assert.deepEqual(Array.from(manualAiGroup.proxies), aiNames);
      assert.equal(output.proxies.find((item) => item.name === aiNames[4]).type, 'hysteria2');
      if (target.file.startsWith('Mihomo内核系/FlClash/')) {
        assert.equal(output.rules, rulesRef);
        assert.equal(output['proxy-groups'], groupsRef);
      }
    }
  });

  test(`${target.file}: JMS node names never create an AI pool without the explicit group`, () => {
    const run = load(target.file);
    const input = fixture();
    input.proxies = input.proxies.filter((item) => !item.name.startsWith('JMS'));
    const names = ['jms LA 01', 'Tokyo-JMS-01', '🇺🇸JMS 02'];
    input.proxies.push(...names.map((name) => proxy(name, true)),
      proxy('ADJMS01'), proxy('JMSProxy Tokyo'), proxy('JMS1 US'), proxy('🇺🇸美国ai解锁'),
      proxy('JMS 剩余流量'),
      { name: 'JMS Direct', type: 'direct' }, { name: 'JMS Reject', type: 'reject' });
    const output = run(input);
    assertValidGroups(output);
    assert.ok(!output['proxy-groups'].some((group) => group.name === 'AI专属'));
    assert.ok(!output['proxy-groups'].some((group) => group.name === 'AI专属(手动)'));
    const globalGroup = output['proxy-groups'].find((group) => group.name === '🌍 全球节点');
    for (const name of names) assert.ok(globalGroup.proxies.includes(name), `${name} stays in the ordinary pool`);
    assert.ok(!output.proxies.some((item) => item.name === 'JMS 剩余流量'));
  });

  test(`${target.file}: explicit AI pools keep their membership even when other JMS nodes exist`, () => {
    const run = load(target.file);
    const input = fixture(['US 01 Node', 'JMS US 01']);
    for (let round = 0; round < 2; round++) {
      const output = run(input);
      assertValidGroups(output);
      const aiGroup = output['proxy-groups'].find((group) => group.name === 'AI专属');
      assert.deepEqual(Array.from(aiGroup.proxies), ['US 01 Node', 'JMS US 01']);
      assert.ok(output['proxy-groups'].find((group) => group.name === '🌍 全球节点').proxies.includes('JMS Home 02'));
    }
  });

  test(`${target.file}: missing, empty, duplicate, and invalid explicit pools never fall back to JMS names`, () => {
    const run = load(target.file);
    const cases = [
      fixture(),
      fixture([]),
      fixture(['missing node', 'DIRECT', null]),
      fixture(['JMS US 01']),
      fixture(['JMS US 01']),
      fixture(['JMS US 01']),
      fixture(['JMS US 01']),
    ];
    cases[3]['proxy-groups'].push({ name: 'AI专属', type: 'select', proxies: ['JMS Home 02'] });
    cases[4]['proxy-groups'][0].type = 'load-balance';
    cases[5]['proxy-groups'][0].name = 'AI专属(手动)';
    cases[6]['proxy-groups'][0].name = 'AI专属 ';
    for (const input of cases) {
      const output = run(input);
      assertValidGroups(output);
      assert.ok(!output['proxy-groups'].some((group) => group.name === 'AI专属'));
      assert.ok(!output['proxy-groups'].some((group) => group.name === 'AI专属(手动)'));
      const anthropic = output['proxy-groups'].find((group) => group.name === '🧠 Anthropic 服务');
      assert.ok(anthropic);
      assert.notEqual(anthropic.proxies[0], 'AI专属');
      assert.notEqual(anthropic.proxies[0], 'AI专属(手动)');
      assert.deepEqual(output.rules.filter((rule) => rule.endsWith(',🧠 Anthropic 服务')), ANTHROPIC_RULES);
      assert.ok(output['proxy-groups'].some((group) => group.name === '🌍 全球节点'));
      assert.equal(output['proxy-groups'].find((group) => group.name === '🧑‍💼 会议协作').proxies[0], 'DIRECT');
      assert.equal(output['proxy-groups'].find((group) => group.name === '🔍 Google 服务').proxies[0], '🌍 全球节点');
    }
  });
}

test('Cloudflare Sub-Store template provides only an explicit AI node list', () => {
  const templatePath = path.join(ROOT, 'SubStore/templates/scki-jms-ai-mihomo.json');
  const template = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
  assert.equal(template.target, 'mihomo');
  const aiGroup = template.config.proxyGroups.find((group) => group.name === 'AI专属');
  assert.ok(aiGroup);
  assert.equal(aiGroup.type, 'select');
  assert.equal(aiGroup.filter, undefined, 'membership must never be inferred from a node name');
  assert.deepEqual(aiGroup.proxies, ['AI Node 01', 'AI Node 02']);
  const input = fixture(aiGroup.proxies);
  input.proxies.push(...aiGroup.proxies.map((name) => proxy(name)));
  for (const target of TARGETS) {
    const output = load(target.file)(structuredClone(input));
    assertValidGroups(output);
    assert.deepEqual(Array.from(output['proxy-groups'].find((group) => group.name === 'AI专属').proxies), aiGroup.proxies);
  }
});
