# Compact Script 3.0

[Завантажити плагін / Download compact_script.js](https://github.com/Dasyakap/blockbench-compact-script/raw/refs/heads/main/compact_script.js)  
Blockbench 5.2+ · Windows desktop tested · Offline · Rust / WebAssembly

Плагін для обміну кубічними моделями Blockbench та простими анімаціями через текст. Усе працює локально. Rust обробляє геометрію через WebAssembly. JavaScript з’єднує ядро з Blockbench, читає команди й рахує токени.

## Встановлення

У Blockbench 5.2+ вибери **File → Plugins → Load Plugin from File** і відкрий **compact_script.js**. Збережи цей файл на постійному місці. Якщо вже використовуєш попередню версію, заміни її файл і натисни **Reload** у списку плагінів. Не завантажуй дві версії разом. Інші файли для роботи не потрібні.

## Перший проєкт

1. Створи Generic Model. Відкрий **Tools → Compact Apply...**, встав текст з rotor.txt й натисни **Apply**.
2. У розділі **Animate** вибери spin і натисни пробіл. Вісім лопатей рухаються по колу, весь ротор піднімається й опускається.
3. Вибери **Tools → Compact Tokens**, щоб порівняти формати з усіма UV та анімаціями. **Copy best** копіює найкоротший варіант за o200k_base. Токенізатор конкретного чату може відрізнятися.
4. Для роботи з ШІ один раз на початку чату встав **Compact Copy AI Guide**. Потім передай текст моделі та опиши потрібну зміну. Переглядай відповіді перед застосуванням. Команда del видаляє елементи. **Compact Apply Clipboard** одразу виконує команди з буфера.
5. Для коротких правок зроби **Compact Snapshot**, відредагуй модель і вибери **Compact Export Changes**. Це контекст для ШІ з новими та зміненими кубами й батьківськими групами. Видалення, порожні групи та анімації туди не входять. Для наступної точки порівняння зроби новий знімок.

**Compact Export → Auto** порівнює Classic, Tiny, Dense, Ultra та Compact v3 після перевірки розпакованих команд. Можна передати тільки виділення або тільки структуру. Для передачі точних UV вибери All. **Compact Convert File...** читає локальні .bbmodel та моделі Minecraft Java у JSON.

## Команди

- `:base 1 0 1 15 1 15` задає протилежні кути. Збіг імені оновлює куб. Використовуй унікальні імена без пробілів.
- `g wheel 8,5,8` задає групу та її центр обертання. Для дочірніх елементів додавай два пробіли відступу.
- `*10x1.4 *4z1.4` створює 40 копій разом з оригіналом. `mx=8` віддзеркалює геометрію відносно X=8. Імена копій отримують суфікси _2, _3 тощо.
- `ring=8,5` розташовує 8 кубів навколо осі Y на радіусі 5 від центра заданого куба. Використовуй окремо від інших повторів, власного повороту та зміщеної точки обертання. Для обертання довільним кутом обирай Generic Model.
- `uv=0,0,2,2` задає UV всіх граней. `n=-` ховає північну грань. Ключі граней — n, e, s, w, u, d.
- `a spin 2 loop` починає анімацію. Рядок із відступом `wheel roty 0:0 1:180 2:360` замінює канал обертання. Доступні rot, pos, scale та скорочення rot і pos із суфіксом x, y або z. Для скорочення інші осі дорівнюють нулю.
- У записі v3 `name~Edigits` перша цифра E задає кількість десяткових знаків, решта ділиться на шість рівних полів. Суфікс /digits містить чотири рівні поля UV. Палітра !1 нумерується від @0. Вручну зручніше писати звичайні числа.

Збережи оригінал .bbmodel. Формат підтримує куби, групи, одну текстуру на куб без пікселів та лінійні ключі кісток із точністю до трьох десяткових знаків. Меші, складні криві та ефекти не переносяться. Для зміни наявних об’єктів важливі імена. Експорт змін не замінює файл проєкту. За один імпорт передавай не більше 4096 кубів у скороченому записі.

## English quick start

Load **compact_script.js** through File → Plugins → Load Plugin from File. Keep the file in place. No separate Wasm, runtime install, account or network connection is needed. Open a Generic Model, paste rotor.txt into Tools → Compact Apply and play spin in Animate. Use Compact Tokens for full-UV comparison or Compact Export for selection and UV options. Snapshot and Export Changes share edited cubes as context, omitting deletions and animation changes. Review commands before applying them. Preserve the .bbmodel for meshes, texture pixels, non-linear keys and other project data.

## Measurements

Six local projects, 148 cubes, o200k_base. The six original files are not distributed.

| Mode | Classic | 2.1 Ultra | 3.0 Auto |
|---|---:|---:|---:|
| All UVs | 12169 | 3223 | 2997 |
| UV None | 4169 | 2325 | 2137 |
| Numbered desk grid with custom top UV | 1194 | 77 | 74 |

Tested in Blockbench Desktop 5.2.4 on Windows. The browser version was not tested.

## Build from source

Use Node.js 22+, npm and a stable Rust compiler with the wasm32-unknown-unknown target. Run `npm ci`, `npm run build`, then `npm test`. Optional local model checks use `node test.cjs path/to/models`. The release includes the compiled plugin. The embedded gpt-tokenizer license appears at the top of the plugin file.
