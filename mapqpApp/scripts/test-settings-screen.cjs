const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function renderSettings(appearance) {
  const changes = [];
  const settings = new Proxy({
    settingsAppearance: appearance, settingsLoaded: true, settingsReadSucceeded: true,
    navigationMode: 'standard', fontSize: 1, distanceUnits: 'imperial', directionStyle: 'natural',
    repeatGuidanceEnabled: true, repeatGuidanceSeconds: 10, guidanceDistance: 25, guidanceRate: 1, guidanceVolume: 1,
    deviceAccessibility: { screenReaderEnabled: false, detectionStatus: {} }, customAccessibilityPreferences: {},
    setSettingsAppearance: value => changes.push(value),
  }, { get: (target, key) => key in target ? target[key] : () => {} });
  const element = (type, props) => ({ type, props: props || {} });
  const passthrough = props => props.children || null;
  const primitive = { Text: 'Text', View: 'View', TouchableOpacity: 'TouchableOpacity', ScrollView: 'ScrollView',
    Platform: { OS: 'android' }, StyleSheet: { create: x => x }, AccessibilityInfo: {},
    useWindowDimensions: () => ({ width: 390, fontScale: 1 }) };
  const palette = { dark: false, monochrome: false, increased: false, preset: 'default', tokens: {},
    palette: { surface: '#fff', outline: '#000' }, color: x => x, iconColors: (background, foreground) => ({ background, foreground }) };
  const react = { useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
    useRef: value => ({ current: value }), useCallback: fn => fn, Children: { map: (children, fn) => [].concat(children || []).map(fn) } };
  const modules = {
    './personalization-settings': { PersonalizationSettings: () => element('Personalization', {}) },
    './settings-accordion': { Accordion: passthrough, HEADER_ICONS: { display: {}, text: {}, accessibility: {}, routing: {}, support: {} },
      SETTINGS_SECTION_TITLES: { appearance: 'Appearance & Personalization', text: 'Text & Navigation Preferences', accessibility: 'Accessibility', routing: 'Routing & Spoken Guidance', support: 'App & Support' } },
    './color-vision-setting': { ColorVisionSetting: () => element('ColorVision', {}), ColorVisionDialog: () => null,
      useColorVisionDialog: () => ({ visible: false, show() {}, close() {}, triggerRef: { current: null } }) },
    '../../hooks/use-settings-theme': { useSettingsPalette: () => palette, useSettingsColors: x => x, useSettingsStyles: x => x },
    './theme-setting': { ThemeChoices: () => element('ThemeChoices', {}), SettingsStatusBar: () => null },
    '@expo/vector-icons/MaterialCommunityIcons': { __esModule: true, default: () => null },
    '@react-native-community/slider': { __esModule: true, default: 'Slider' },
    'expo-router': { router: { push() {} }, useFocusEffect() {} },
    react, 'react/jsx-runtime': { jsx: element, jsxs: element, Fragment: passthrough }, 'react-native': primitive,
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    '../../context/settings-context': { useSettings: () => settings },
    '../../hooks/use-accessibility-preferences': { useAccessibilityPreferences: () => ({ screenReaderEnabled: false }), accessibilityControlState: () => ({}) },
    '../../utils/user-study-survey': { openUserStudySurvey() {} },
    './preference-icon': { PreferenceIcon: () => null },
  };
  const code = ts.transpileModule(fs.readFileSync('src/components/settings/settings-screen.tsx', 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require(name) { assert.ok(name in modules, `Unexpected module ${name}`); return modules[name]; },
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, console });
  const root = exports.SettingsScreen({ mapVersion: '1', onBack() {}, onHome() {}, onDelete() {}, onNavigationModeChange() {},
    onFontSizeAccessibilityAction() {}, accessibilityControls: [] });
  const nodes = [];
  function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== 'object') return;
    if (typeof node.type === 'function') return visit(node.type(node.props));
    nodes.push(node);
    visit(node.props.children);
  }
  visit(root);
  return { nodes, changes };
}

for (const appearance of ['standard', 'accessible']) {
  test(`${appearance} uses the shared controls and can switch settings layout`, () => {
    const { nodes, changes } = renderSettings(appearance);
    assert.ok(nodes.some(node => node.type === 'Personalization'));
    assert.ok(nodes.some(node => node.type === 'ColorVision'));
    assert.ok(nodes.some(node => node.type === 'ThemeChoices'));
    const standard = nodes.find(node => node.props.accessibilityLabel === 'Standard Settings layout');
    const accessible = nodes.find(node => node.props.accessibilityLabel === 'Accessible Settings layout');
    assert.equal(standard.props.accessibilityState.selected, appearance === 'standard');
    assert.equal(accessible.props.accessibilityState.selected, appearance === 'accessible');
    (appearance === 'standard' ? accessible : standard).props.onPress();
    assert.deepEqual(changes, [appearance === 'standard' ? 'accessible' : 'standard']);
    assert.ok(nodes.some(node => node.props.accessibilityLabel === 'Text size'));
    assert.ok(nodes.some(node => node.props.accessibilityLabel === 'Return to Home'));
  });
}
