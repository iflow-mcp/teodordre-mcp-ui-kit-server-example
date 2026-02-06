/**
 * Скрипт генерации документации для Vue компонентов
 *
 * Использует vue-docgen-api для парсинга .vue файлов
 * и извлечения информации о props, events, slots.
 *
 * Запуск: npm run generate
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as url from 'node:url';
import { glob } from 'glob';
import { parse } from 'vue-docgen-api';
const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.resolve(PROJECT_ROOT, 'data');
/**
 * 👇 ИЗМЕНИТЕ ЭТУ КОНФИГУРАЦИЮ ПОД СВОЙ ПРОЕКТ
 *
 * Укажите путь к вашему UI-kit и паттерны для поиска компонентов.
 */
const PACKAGES_TO_DOCUMENT = [
    {
        name: 'my-ui-kit',
        alias: '@my-company/ui-kit',
        path: path.resolve(PROJECT_ROOT, '../packages/ui-kit'), // 👈 путь к вашему UI-kit
        componentsGlob: 'src/components/**/*.vue',
        iconsGlob: 'src/components/icons/**/*.vue',
    },
    // Добавьте другие пакеты при необходимости:
    // {
    //   name: 'another-kit',
    //   alias: '@my-company/another-kit',
    //   path: path.resolve(PROJECT_ROOT, '../packages/another-kit'),
    //   componentsGlob: 'components/**/*.vue',
    // },
];
/**
 * Алиасы для резолва импортов внутри компонентов.
 * Нужны если ваши компоненты импортируют друг друга через алиасы.
 */
const PACKAGE_ALIASES = {
    '@my-company/ui-kit': path.resolve(PROJECT_ROOT, '../packages/ui-kit'),
    '@my-company/utils': path.resolve(PROJECT_ROOT, '../packages/utils'),
    // Добавьте ваши алиасы
};
// ============================================================================
// Утилиты
// ============================================================================
function getParseOptions() {
    return {
        alias: PACKAGE_ALIASES,
        validExtends: (fullFilePath) => {
            return !fullFilePath.includes('node_modules');
        },
    };
}
function getCategoryFromPath(filePath) {
    const parts = filePath.split(path.sep);
    const componentsIndex = parts.findIndex((p) => p === 'components');
    if (componentsIndex !== -1 && parts[componentsIndex + 1]) {
        return parts[componentsIndex + 1];
    }
    return 'other';
}
function isIconComponent(filePath) {
    return filePath.includes('/icons/') || filePath.includes('\\icons\\');
}
async function parseComponent(absolutePath, packageConfig) {
    try {
        const componentDoc = await parse(absolutePath, getParseOptions());
        const relativePath = path.relative(packageConfig.path, absolutePath);
        return {
            ...componentDoc,
            package: packageConfig.name,
            packageAlias: packageConfig.alias,
            relativePath,
            absolutePath,
            category: getCategoryFromPath(relativePath),
            isIcon: isIconComponent(absolutePath),
            generatedAt: new Date().toISOString(),
        };
    }
    catch (error) {
        console.error(`❌ Ошибка парсинга ${absolutePath}:`, error);
        return null;
    }
}
function saveComponentDoc(doc) {
    const packageDir = path.join(DATA_DIR, doc.package);
    fs.mkdirSync(packageDir, { recursive: true });
    const fileName = `${doc.displayName || doc.exportName || 'Unknown'}.json`;
    const filePath = path.join(packageDir, fileName);
    fs.writeFileSync(filePath, JSON.stringify(doc, null, 2), 'utf-8');
}
function saveIndex(index) {
    const filePath = path.join(DATA_DIR, 'index.json');
    fs.writeFileSync(filePath, JSON.stringify(index, null, 2), 'utf-8');
}
// ============================================================================
// Главная функция
// ============================================================================
async function generateDocs() {
    console.log('🚀 Генерация документации Vue компонентов...\n');
    // Очищаем папку data
    if (fs.existsSync(DATA_DIR)) {
        fs.rmSync(DATA_DIR, { recursive: true });
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const index = {
        generatedAt: new Date().toISOString(),
        packages: [],
        components: [],
    };
    for (const packageConfig of PACKAGES_TO_DOCUMENT) {
        console.log(`📦 Пакет: ${packageConfig.alias}`);
        if (!fs.existsSync(packageConfig.path)) {
            console.error(`   ⚠️  Путь не найден: ${packageConfig.path}`);
            console.error(`   💡 Укажите правильный путь в PACKAGES_TO_DOCUMENT`);
            continue;
        }
        const componentsPattern = path.join(packageConfig.path, packageConfig.componentsGlob);
        const componentFiles = await glob(componentsPattern, { absolute: true });
        console.log(`   Найдено: ${componentFiles.length} файлов`);
        let componentsCount = 0;
        let iconsCount = 0;
        for (const filePath of componentFiles) {
            const doc = await parseComponent(filePath, packageConfig);
            if (doc) {
                saveComponentDoc(doc);
                if (doc.isIcon) {
                    iconsCount++;
                }
                else {
                    componentsCount++;
                }
                index.components.push({
                    name: doc.displayName || doc.exportName || 'Unknown',
                    package: packageConfig.name,
                    category: doc.category,
                    isIcon: doc.isIcon,
                    description: doc.description || '',
                    propsCount: doc.props?.length || 0,
                    eventsCount: doc.events?.length || 0,
                    slotsCount: doc.slots?.length || 0,
                });
                const icon = doc.isIcon ? '🎨' : '📄';
                console.log(`   ${icon} ${doc.displayName || doc.exportName}`);
            }
        }
        index.packages.push({
            name: packageConfig.name,
            alias: packageConfig.alias,
            componentsCount,
            iconsCount,
        });
        console.log(`   ✅ Компонентов: ${componentsCount}, Иконок: ${iconsCount}\n`);
    }
    saveIndex(index);
    console.log('═'.repeat(50));
    console.log('📊 Итого:');
    console.log(`   Компонентов: ${index.components.filter((c) => !c.isIcon).length}`);
    console.log(`   Иконок: ${index.components.filter((c) => c.isIcon).length}`);
    console.log('═'.repeat(50));
    console.log(`\n✅ Документация сохранена в: ${DATA_DIR}`);
}
generateDocs().catch((error) => {
    console.error('💥 Ошибка:', error);
    process.exit(1);
});
