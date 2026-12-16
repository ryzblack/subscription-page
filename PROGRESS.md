# PROGRESS — редизайн Remnawave Subscription Page

**Статус:** реализация редизайна, `Dockerfile`, `update.sh` и локальная верификация завершены. Изменения готовы к ревью и тестированию на реальном Docker-сервере с панелью Remnawave 2.8.0 (без push и без запуска на боевом сервере).

## 1. Анализ
- [x] Изучить структуру форка, Git remote, текущую ветку и исходные настройки.
- [x] Определить стек, компоненты, стили и оригинальные механизмы конфигурации.
- [x] Проверить совместимость исходной базы с Remnawave 2.8.0.
- [x] Изучить скриншот, живой референс и доступные анимации.
- [x] Извлечь палитру из аватарки и баннера.
- [x] Уточнить SPEC.md по результатам анализа.

## 2. Редизайн
- [x] Настроить визуальные токены в существующей системе стилизации.
- [x] Реализовать Bento Grid и общую композицию.
- [x] Оформить профиль, статус, трафик и срок подписки.
- [x] Оформить переключатель платформ и карточки клиентов.
- [x] Оформить блоки установки, добавления подписки и инструкций.
- [x] Реализовать декоративные формы и волнистые линии.
- [x] Сохранить оригинальные анимации и воспроизвести наблюдаемые эффекты референса.
- [x] Адаптировать интерфейс под мобильные устройства и планшеты.
- [x] Проверить состояния загрузки, ошибок и доступность интерфейса.

## 3. Сохранение функциональности
- [x] Проверить отсутствие ненужных изменений API и серверной логики.
- [x] Проверить оригинальную конфигурацию названия, логотипа и других параметров из панели.
- [x] Проверить динамические платформы, клиентов, инструкции и ссылки.
- [x] Проверить локализацию и данные подписки.
- [x] Проверить копирование, deep links и прочие оригинальные функции.
- [x] Проверить совместимость с Remnawave 2.8.0 и зафиксировать способ проверки.

## 4. Docker и обновление
- [x] Проверить существующий Dockerfile и production-сборку.
- [x] Создать update.sh с определением целевого сервиса.
- [x] Реализовать резервное копирование и сохранение конфигурации.
- [x] Реализовать обновление только страницы подписки и проверку запуска.
- [x] Реализовать автоматический и ручной откат.
- [x] Проверить dry-run, повторный запуск и сценарий ошибки в тестовом окружении.
- [x] Документировать сборку, обновление и откат в README.md.

## 5. Финальная проверка
- [x] Запустить сборку, линтер, типизацию и доступные тесты.
- [x] Сравнить скриншоты с референсом.
- [x] Проверить адаптивность и анимации.
- [ ] Проверить Docker-образ и сценарии обновления *(см. ограничения: `docker.sock` недоступен в текущей среде, `docker build` не запускался; `update.sh` проверен на 7/7 сценариях с mock-Docker)*.
- [x] Исправить обнаруженные дефекты.
- [x] Проверить итоговый Git diff на лишние изменения и чувствительные данные.
- [x] Актуализировать SPEC.md, PROGRESS.md и README.md.
- [x] Подготовить итоговый отчёт с командами и ограничениями.

## Журнал работы

### 2026-12-11 — Этап 1: Анализ репозитория, совместимости и референсов
- Изучен форк `ryzblack/subscription-page` (ветка `main`, релиз `v8.0.1`, коммит `9045728`).
- Выполнен пофайловый diff `@remnawave/backend-contract@2.8.0` vs `3.1.1` и `@remnawave/subscription-page-types@0.4.0` vs `0.5.0`/`0.5.1`: все 6 API-эндпоинтов и схемы ответов идентичны на сетевом уровне. База `v8.0.1` оставлена без даунгрейда.
- Через браузер изучен живой референс на десктопе (`1440x900`), планшете (`768x1024`) и телефоне (`390x844`), включая модальное окно ссылки, вкладки платформ, карточки клиентов, органические clip-path формы и волнистый прогресс трафика.
- Извлечены точные доминантные цвета из аватарки и баннера: `#080808` (фон) и `#F1396B` (акцент).
- Обновлён `SPEC.md`.

### 2026-12-11 — Этап 2–3: Редизайн Frontend (Black & Pink Bento Grid)
- Изменённые/добавленные файлы (только `frontend/`):
  - `frontend/index.html`, `frontend/src/global.css`, `frontend/src/shared/constants/theme/theme.ts`, `frontend/src/shared/constants/theme/overrides/card/card.module.css`, `frontend/src/shared/utils/config-parser/color-parser.util.ts`
  - `frontend/src/shared/ui/bento-shapes/*` (SVG `clipPath` формы `#bentoMorph`, `#bentoFlow`, `#bentoFlow2`, `#bentoClover`, `#bentoFlower`, `#bentoPuffy`, `#bentoSunny`, `#bentoGem`, ambient-фон и волнистый SVG-индикатор трафика)
  - `frontend/src/app/layouts/root/*`, `frontend/src/pages/main/ui/components/*`
  - `frontend/src/widgets/main/subscription-info/*` (Bento профиль: Hero, волна трафика, плитки USER/STATUS, карточка срока действия; сохранены режимы `cards`, `expanded`, `collapsed`, `hidden`)
  - `frontend/src/widgets/main/installation-guide/*` (сегментированные вкладки платформ, Bento-карточки клиентов, 2x2 Bento-сетка шагов, мобильная кнопка быстрого добавления из динамической кнопки `subscriptionLink`; также оформлены `timeline`, `accordion`, `minimal`)
  - `frontend/src/widgets/main/subscription-link/*`, `frontend/src/widgets/main/raw-keys/*`, `frontend/src/shared/ui/language-picker/*`, `frontend/src/shared/ui/theme-icon/*`, `frontend/src/shared/ui/loading-screen/loading-screen.tsx`, `frontend/src/pages/errors/5xx-error/*`
- `backend/` не изменялся (`git diff --stat -- backend/` пуст).
- При визуальной проверке через локальный сервер с mock-панелью Remnawave `2.8.0` обнаружены и исправлены дефекты: высота левой карточки при наличии блока `RawKeys`, прозрачность фона модального окна Mantine, обрезка коротких имён пользователей, нулевой размер SVG-иконок в `ThemeIconShared` (режим `accordion`/`timeline`/`minimal`), синхронизация `<html lang>` при смене локали и более выразительная 4-лепестковая форма аватара `#bentoMorph`.

### 2026-12-11 — Этап 4–5: Docker, update.sh, документация и финальная проверка
- Обновлён `Dockerfile` (добавлена стадия `frontend-build` для автономной сборки без предварительной сборки на хосте; runtime-контракт `pm2-runtime`, `docker-entrypoint.sh`, `HEALTHCHECK /internal/health` сохранён без изменений) и добавлен `.dockerignore`.
- Создан `update.sh` с автодетектом Compose-проекта/сервиса (с отказом угадывать при неоднозначности), валидацией `compose config -q`, бэкапами `0700`/`0600`, тегированием предыдущего образа, обновлением только целевого сервиса (`--no-deps --force-recreate`), ожиданием готовности, автооткатом при ошибке и флагами `--help`, `--path`, `--service`, `--dry-run`, `--rollback`.
- В ходе изолированного тестирования `update.sh` обнаружены и исправлены 2 бага: код возврата `1` из `cleanup()` при пустом `TEMP_FILES` и попадание `[OK]`-лога в `backup_dir` при подстановке вывода `create_backup`. После исправления все 7/7 тестов пройдены.
- Обновлён `README.md`, выполнен аудит `git status` и проверка отсутствия приватного URL референса в репозитории.

### 2026-12-11 — Этап 6: Доработка анимаций 1 в 1 с референсом и формы логотипа
- Обновлён `frontend/src/shared/ui/bento-shapes/bento-shapes.tsx`:
  - Добавлен фиксированный `clip-path` `#bentoLogoCookie` (волнистая форма логотипа 1 в 1 с фото пользователя) для `.brandMark` + анимированный 4-полосный эквалайзер (`bentoEqualizer`) при отсутствии кастомного `logoUrl`.
  - Реализован 60fps `requestAnimationFrame`-морфинг SVG `<clipPath>` `#bentoMorph` (12-лепестковый волнистый круг -> 4-лепестковый клевер -> 8-лепестковый цветок -> 6-лепестковая форма), `#bentoFlow` и `#bentoFlow2` (угловые декоративные фигуры и фоновые силуэты), с защитой от отрицательного первого кадра `rAF` и поддержкой `prefers-reduced-motion`.
- Добавлена полная хореография появления элементов при загрузке (`bentoTopbarIn`, `bentoRiseIn`, `bentoAvatarPop`, `bentoSlideRight`), spring-слой выделения карточки клиента (`.appSel`), выраженная каскадная spring-анимация карточек шагов при переключении платформ/клиентов, hover-микроанимации всех иконок и spring-появление модального окна (`bentoSheetIn`).
- Проверено в браузере: 0 ошибок в консоли, подтверждён живой морфинг аватара, угловых фигур и сохранение волнистой формы логотипа.

### 2026-12-11 — Этап 7: Точная 1920×1080 вёрстка 1 в 1, живая волна трафика и каскад открытия
- Добавлен точный `@media (min-width: 1700px) and (min-height: 880px)` брейкпоинт 1 в 1 с референсом: `max-width: none`, `min-height: 100dvh`, `--bento-pad-x: 48px`, `--bento-r-lg: 40px`, `--bento-r-sm: 12px`, `470px` левая колонка, `104px` аватар, `56px` иконки шагов и растягивание 2×2 сетки шагов (`grid-auto-rows: 1fr`) на всю высоту `1080px` экрана вровень с карточкой `Expires`.
- Доработана анимация полоски трафика ([bento-shapes.tsx](file:///mnt/data/subscription-page/frontend/src/shared/ui/bento-shapes/bento-shapes.tsx)): для безлимитного трафика бежит волна `bentoWaveDash` (`stroke-dasharray: 26 74`, `6s linear infinite`), а для лимитированного трафика добавлен плавный выезд заполнения `0% -> N%` при открытии страницы + бегущий световой блик (`waveFlowCapped`) внутри заполненного участка.
- Убран долгий простой у угловых органических фигур (`#bentoFlow` и `#bentoFlow2` теперь непрерывно плавно морфят с `easeInOutSine` + `bentoSway` / `bentoSwayRev`).
- Настроен полный каскад появления страницы 1 в 1 с последовательностью референса (`0ms..1050ms`: шапка → Hero → упругий spin-pop аватара → имя → чип статуса → трафик → плитки → срок действия → заголовок/вкладки → `back.out` карточки клиентов → каскад карточек шагов), при этом последующие переключения вкладок/клиентов анимируют шаги мгновенно без стартовой задержки.
- Проверено в браузере на `1920×1080` (`/active_unlimited` и `/capped_warn`): 0 ошибок в консоли, 0 горизонтального переполнения, точное совпадение размеров (`topbar: 104px`, `shell: 976px`, `side: 470×936`, 2×2 шаги выровнены по `y=1040`).

### 2026-12-11 — Этап 8: Удаление механизма сворачивания, точные пропорции Hero и синхронизация анимаций 1 в 1
- Удалён механизм сворачивания карточки пользователя (`collapsible`, `<Collapse>`, кнопка со стрелкой) во всех режимах (`cards`, `expanded`, `collapsed` теперь всегда рендерят полностью раскрытый `BentoProfileWidget` с немедленно видимыми `USER`, `STATUS` и сроком действия; `hidden` продолжает скрывать блок по настройке панели).
- Приведены в точное соответствие с оригиналом пропорции карточки пользователя и левой колонки на всех разрешениях (на `1920×1080` получено попиксельное совпадение с референсом: `Hero 470×727px`, `USER/STATUS 470×93px`, `Expires 470×104px`, `aside 470×936px` вровень с `Setup 1330×936px`; на `1440×900` — `aside 392×706.83px` вровень с `Setup 706.83px`).
- Повторно извлечены дословные CSS-правила референса (base, `>= 900px`, `900–1279px`, `>= 1700px && >= 880px`) и выполнены многокадровые замеры динамики:
  - `#bentoMorph` приведён к точному 12-секундному 3-фазному циклу оригинала (4-лепестковый клевер → скворкл → 12-волновой круг, `2.6s` удержание + `1.4s` переход), ореол `.avatarHalo` — `m3pulse 6s ease-in-out infinite` (`scale 1 → 1.07`, `opacity 0.45 → 0.85`).
  - Фоновые слои (`m3float 30s`, `m3float2 36s`, `m3sway 19s`, `m3swayr 23s`), угловые фигуры (`20s/21s/22s/24s/25s`), волна трафика (`stroke-dasharray: 26 74`, `6s linear infinite`, 3 светлых участка слева направо + плавный выезд и бегущий блик для лимитированного трафика), hover/active-переходы вкладок/клиентов/кнопок приведены к оригинальным таймингам и кривым.
- **Зафиксированное ограничение анализа референса:** песочница браузера в этой среде скрывает содержимое `<script>` и маскирует `d`-атрибуты скрытого `<svg id="m3-defs">`, а локальный MCP Playwright требует отсутствующий `/opt/google/chrome/chrome`. Поэтому точные векторные траектории `<clipPath>` и параметры GSAP-таймлайна реконструированы по дословным правилам `<style>`, замерам live DOM-мутаций и покадровой съёмке референса, после чего проверены покадровым сравнением обеих страниц в браузере на `1920×1080`, `1440×900` и `390×844` (0 ошибок в консоли, 0 переполнений).

## Результаты проверок
| Проверка | Статус | Команда / результат |
|---|---|---|
| Production-сборка | Пройдена | `cd frontend && npm run start:build` (exit 0, 3.15s); `cd backend && npm run build` (exit 0, 3.35s) |
| Линтер и типизация | Пройдена (с примечанием по backend lint) | Frontend: `npm run typecheck` (0 errors), `npm run lint` (0 errors, 1 upstream warning в неизменённом `main.page.connector.tsx`). Backend: `npm run typecheck` (0 errors); `npm run lint` в неизменённом upstream требует неустановленный `eslint-plugin-perfectionist` |
| Функциональность | Пройдена (mock-панель 2.8.0) | Проверены в браузере: динамический брендинг и UI-режимы (`cards`, `collapsed`, `accordion`), 7 платформ, клиенты, кнопки, модальное окно QR/копирования, `RawKeys`, локали `en`/`ru`/`fa` (включая RTL), лимитированный/безлимитный трафик, статусы `ACTIVE`/`EXPIRED`, 0 ошибок в консоли |
| Визуальное соответствие | Пройдено | Визуальное сравнение скриншотов на `1440x900`, `768x1024`, `390x844`; 0 горизонтального переполнения |
| Remnawave 2.8.0 | Проверена статически + mock | Пофайловый diff контрактов `2.8.0` vs `3.1.1` и `0.4.0` vs `0.5.0`/`0.5.1` + запуск неизменённого backend против mock-панели `2.8.0` (`[OK] Connected to Remnawave v2.8.0`). На живой боевой панели `2.8.0` не проверялось |
| Docker | Не проверен на daemon | В текущей среде нет прав на `/var/run/docker.sock` (`permission denied`). Сборка образа `docker build` не запускалась; проверен multi-stage `Dockerfile` и обе локальные production-сборки (`frontend` + `backend`) |
| update.sh и откат | Проверены в изолированном стенде | `bash -n update.sh` (exit 0) + 7/7 тестов с mock-Docker: `--help`, отказ при неоднозначности, `--dry-run`, обновление + права `0700`/`0600` + сохранение `.env` и соседних сервисов, повторный запуск, автооткат при `unhealthy`, ручной `--rollback` |

## Ограничения и открытые вопросы
1. **Живая панель Remnawave 2.8.0:** проверка совместимости выполнена статическим анализом API-контрактов и запуском против локальной mock-панели `2.8.0`. Перед выкаткой в production рекомендуется проверить страницу на тестовом инстансе реальной панели `2.8.0`.
2. **Docker daemon в текущей среде:** `/var/run/docker.sock` недоступен для текущего пользователя (`permission denied`), поэтому реальный `docker build` и запуск контейнера не выполнялись. На сервере с доступом к Docker выполните `docker build -t remnawave-subscription-page-custom:local .` и `./update.sh --path <compose-dir> --dry-run` перед применением.
3. **Backend `oxlint` (upstream):** неизменённый `backend/.oxlintrc.json` ссылается на `eslint-plugin-perfectionist`, отсутствующий в `backend/package.json`. Backend намеренно не модифицировался.

## Следующий шаг
Выполнение независимого аудита и точного воспроизведения анимаций (RED → GREEN → REFACTOR).

---

## Этап 9 (Независимый аудит анимаций — RED → GREEN → REFACTOR)

### Использованные Skills и инструменты
- **Skills (`SKILL.md` изучены и применены):**
  - `animate` (`/home/sysadmin/.agents/skills/animate/SKILL.md`) — выбор оптимального механизма (CSS keyframes / SVG SMIL / WAAPI), composite-only свойства (`transform`, `opacity`, `clip-path`, `stroke-dashoffset`), reduced-motion.
  - `animation-performance` (`/home/sysadmin/.agents/skills/animation-performance/SKILL.md`) — отсутствие React `setState` на каждом кадре `rAF`, вынос движения в композитор (CSS/WAAPI/SMIL), запрет `transition: all`.
  - `choreograph` (`/home/sysadmin/.agents/skills/choreograph/SKILL.md`) — таймлайн загрузки, 2-фазное переключение шагов (exit → enter), обработка прерываний при быстрых кликах.
  - `emil-design-eng` (`/home/sysadmin/.agents/skills/emil-design-eng/SKILL.md`) — press/hover feedback, `clearProps`/сброс transform после входа, slow-motion и покадровая проверка.
  - `improve-animations` (`/home/sysadmin/.agents/skills/improve-animations/SKILL.md`) — структурированный аудит по категориям (easing, duration, physicality, interruptibility, performance, accessibility).
- **Инструменты:** Playwright (`playwright-core` 1.63.0), Chromium `155.0.8059.79`, Chrome DevTools Protocol (`Animation.enable`), Web Animations API (`document.getAnimations()`), Node native test runner (`node --test`), `ffmpeg-1013` (запись видео), попиксельный/полярный анализ SVG-силуэтов.

### Результаты RED-фазы (до исправлений, `AUDIT_PHASE=before`)
Команда: `AUDIT_PHASE=before node --test tests/animations/animation-audit.test.mjs`
Результат: **0 passed / 10 failed** (отчёт: `tests/animations/artifacts/reports/audit-before.json`).

### Подтверждённые первопричины расхождений
1. **Критическая первопричина #1 — Хеширование `@keyframes` в CSS Modules (Vite 8):** все `@keyframes bento*` были объявлены в `frontend/src/global.css`, но использовались в `*.module.css` без локального объявления. Сборщик хешировал ссылки (`_bentoWaveDash_1nmf1_1`, `_bentoSway_17w7q_1`, `_bentoPulse_17w7q_1`, `_bentoFloatA_1nmf1_1`, `_bentoRiseIn_...`), в результате чего **ни одна из 30+ CSS-анимаций не запускалась вообще** (`totalRunningAnimations: 0`, скорость волны `0.00 ед./с`, все элементы входа с `minOp = 1`, эквалайзер и все декоративные покачивания неподвижны).
2. **Первопричина #2 — Неверный морфинг SVG `<clipPath>` (`#bentoMorph`, `#bentoFlow`, `#bentoFlow2`):** вместо нативного SVG SMIL `<animate attributeName="d">` с плавными кубическими кривыми Безье `C` и точными периодами (`17s` 2-фазный `#shMorph`, `26s` 5-фазный `#shFlow`, `19s` 4-фазный `#shFlow2`, без статических пауз) использовался JS `rAF`-цикл с 96-угольными ломаными (`L`), вымышленными периодами (`12s`/`13.8s`/`15s`) и заморозками (`2.6s`/`1.4s`/`1.6s`), а `.brandMark` использовал статичный `#bentoLogoCookie` вместо `#bentoMorph`.
3. **Первопричина #3 — Лимитированный трафик и счётчик:** в лимитированном режиме `.waveFlow` должен продолжать бежать по всей волне с `opacity: 0.35`, а заливка `#waveClipRect` и числовой счётчик `.trafficUsed` должны синхронно раскрываться с задержкой `350ms` и длительностью `1400ms` (`power2.out`). Ранее использовался отдельный неработающий `waveFlowCapped`, отсутствовал счётчик и была неверная длительность/задержка.
4. **Первопричина #4 — Хореография загрузки и переключения:** входная хореография была нерабочей из-за #1, а её тайминги и порядок (в частности `installHead` начинался раньше `expiry`, `trafficBlock` смещался по Y вместо чистого fade, `avatar` затухал в `opacity: 0`, `fab` не анимировался) противоречили референсу; к тому же `animation-fill-mode: both` конфликтовал бы с `:active`-трансформациями. Переключение VPN-клиентов не имело 2-фазного выхода (`exit` 200ms `y:-10` обратный stagger → `enter` 450ms `y:18`).
5. **Первопричина #5 — Позиции фоновых фигур и мелкие переходы:** на мобильном `blobA`/`blobB`/`blobC` были зеркально переставлены, на десктопе `blobD`/`blobE` имели неверные координаты; длительности `transition` кнопок (`transform 0.22s` вместо `0.12s`, `border-radius 0.22s` вместо `0.3s`), вкладок (`0.22s` вместо `0.3s`), эквалайзера (`transform-origin: bottom` вместо `center`, `scaleY(0.32)` вместо `0.3`) и модального окна (`y:28, scale:0.93, 0.38s` вместо `y:40, scale:0.97, 0.45s`) отличались от референса.
6. **Первопричина #6 — `prefers-reduced-motion`:** SVG SMIL-анимации не ставились на паузу, а фоновые/волновые CSS-анимации не отключались через `animation: none`.
7. **Первопричина #7 — Конфликт `page.module.css`:** глобальный `fadeIn 0.5s` на `<Page>` перекрывал начальную фазу хореографии `.topbar`/`.hero`.

### Внесённые исправления
- [bento-motion.ts](file:///mnt/data/subscription-page/frontend/src/shared/utils/motion/bento-motion.ts) — единый WAAPI-движок хореографии (`runPageEntranceChoreography`, `animateFrom`, `animateTo`, `easePower2Out`, `prefersReducedMotion`) с `fill: 'backwards'` для аппаратного ускорения на композиторе и автоматической очистки `transform`/`opacity` после завершения.
- [bento-shapes.tsx](file:///mnt/data/subscription-page/frontend/src/shared/ui/bento-shapes/bento-shapes.tsx) и [bento-shapes.module.css](file:///mnt/data/subscription-page/frontend/src/shared/ui/bento-shapes/bento-shapes.module.css) — локальные `@keyframes` (`bentoFloatA`, `bentoFloatB`, `bentoSway`, `bentoSwayRev`, `bentoWaveDash`), синтез плавных кубических кривых Безье (`C`) из Фурье-гармоник и нативный SVG SMIL `<animate attributeName="d">` (`#bentoMorph` 17s, `#bentoFlow` 26s, `#bentoFlow2` 19s) с паузой при `prefers-reduced-motion`, точные координаты фоновых пятен (mobile + desktop) и лимитированная волна трафика (`waveFlow` `opacity: 0.35` + `#waveClipRect` `delay: 350ms`, `dur: 1400ms`, `power2.out`).
- [bento-profile.widget.tsx](file:///mnt/data/subscription-page/frontend/src/widgets/main/subscription-info/bento-profile.widget.tsx) и [bento-profile.module.css](file:///mnt/data/subscription-page/frontend/src/widgets/main/subscription-info/bento-profile.module.css) — локальные `@keyframes` (`bentoSway`, `bentoSwayRev`, `bentoPulse`), синхронизированный `rAF`-счётчик `trafficUsed` (`350ms + 1400ms`, без React `setState` на кадр), `data-bento-anim` маркеры для хореографии, `prefers-reduced-motion`.
- [main.page.component.tsx](file:///mnt/data/subscription-page/frontend/src/pages/main/ui/components/main.page.component.tsx) и [main.page.module.css](file:///mnt/data/subscription-page/frontend/src/pages/main/ui/components/main.page.module.css) — запуск `runPageEntranceChoreography` в `useLayoutEffect`, `.brandMark` на `#bentoMorph`, локальный `@keyframes bentoEqualizer` (`scaleY(0.3) ↔ scaleY(1)`, `transform-origin: center`, `1100ms`, задержки `0/180/360/540ms`).
- [installation-guide.connector.tsx](file:///mnt/data/subscription-page/frontend/src/widgets/main/installation-guide/installation-guide.connector.tsx), [installation-guide.module.css](file:///mnt/data/subscription-page/frontend/src/widgets/main/installation-guide/installation-guide.module.css), [cards-block.component.tsx](file:///mnt/data/subscription-page/frontend/src/widgets/main/installation-guide/components/blocks/cards/cards-block.component.tsx), [cards-block.module.css](file:///mnt/data/subscription-page/frontend/src/widgets/main/installation-guide/components/blocks/cards/cards-block.module.css) — 2-фазное переключение шагов (exit 200ms `y:-10` обратный stagger 30ms → enter 450ms `y:18` stagger 60ms) с `displayedEpoch` (защита от залипания при быстрых кликах туда-обратно), локальные `@keyframes bentoSway`/`bentoSwayRev` (`22s`/`24s`/`25s`), точные transitions кнопок (`transform 0.12s`, `border-radius 0.3s`) и вкладок (`border-radius 0.3s`, `.platCheck width 0.3s`).
- [subscription-link.module.css](file:///mnt/data/subscription-page/frontend/src/widgets/main/subscription-link/subscription-link.module.css), [language-picker.module.css](file:///mnt/data/subscription-page/frontend/src/shared/ui/language-picker/language-picker.module.css), [raw-keys.module.css](file:///mnt/data/subscription-page/frontend/src/widgets/main/raw-keys/raw-keys.module.css), [accordion-block.module.css](file:///mnt/data/subscription-page/frontend/src/widgets/main/installation-guide/components/blocks/accordion/accordion-block.module.css), [timeline-block.module.css](file:///mnt/data/subscription-page/frontend/src/widgets/main/installation-guide/components/blocks/timeline/timeline-block.module.css), [minimal-block.module.css](file:///mnt/data/subscription-page/frontend/src/widgets/main/installation-guide/components/blocks/minimal/minimal-block.module.css), [page.module.css](file:///mnt/data/subscription-page/frontend/src/shared/ui/page/page.module.css), [global.css](file:///mnt/data/subscription-page/frontend/src/global.css) — локальные `@keyframes`, точные transitions и чистый `prefers-reduced-motion`.

### Результаты GREEN-фазы и верификации (после исправлений)
- **Автоматизированный аудит (`AUDIT_PHASE=after node --test tests/animations/animation-audit.test.mjs`):** **11 / 11 passed (0 failed)** (отчёт: `tests/animations/artifacts/reports/audit-after.json`).
  - В ходе добавления теста #11 (стресс-тест быстрых переключений) был дополнительно выявлен и устранён баг залипания `opacity: 0` при быстром возврате на исходную вкладку/клиент до завершения 200ms фазы выхода (исправлено через `displayedEpoch`).
- **Покадровое сравнение с референсом на 2 полных циклах (`tests/animations/frame-compare.mjs`, отчёт `tests/animations/artifacts/reports/frame-comparison.json`):**
  - Аватар `#bentoMorph` vs `#shMorph` (2 цикла по 17s = 0..34s, 11 синхронизированных кадров, нормализованная маска силуэта): **`minIoU = 0.9873`**, **`avgIoU = 0.9913`**.
  - Волнистая линия `#waveFlow` (2 цикла по 6s = 0..12s, 13 синхронизированных кадров): **`maxDashoffsetDiff = 0.00`**, **`minBrightMaskIoU = 0.9983`**, **`avgBrightMaskIoU = 0.9983`**.
  - Записана высокочастотная последовательность кадров (129 кадров) и видео WebM (`tests/animations/artifacts/videos/local-after-1920x1080.webm`).
- **Паритет dev и production (`node tests/animations/dev-parity.mjs`):** `DEV-VS-PROD PARITY: PASS` (`runningCount: 11`, идентичные длительности и SMIL 17s/26s/19s, длина волны `311.91`).
- **Сборки и проверки:**
  - Frontend: `npm run typecheck` (0 errors), `npm run lint` (0 errors, 1 upstream warning в неизменённом `main.page.connector.tsx`), `npm run start:build` (exit 0, 5.77s; SHA-256: `index-B-pojFFZ.js`, `index-XWhhSPh-.css` — все `animation` хэши 1:1 соответствуют `@keyframes`).
  - Backend: `npm run typecheck` (0 errors), `npm run build` (Rspack compiled in 5.50s), `git diff --stat -- backend/` пуст.
  - `bash -n update.sh`: exit 0.
- **Адаптивность:** 8/8 контрольных разрешений (`1920×1080`, `1440×900`, `1366×768`, `1024×768`, `768×1024`, `430×932`, `390×844`, `360×800`) — `0px` горизонтального переполнения, `0` ошибок консоли/сети, все анимации работают.

### Непроверенные требования и ограничения среды (честная фиксация)
1. **Локальный Docker build / container run:** `/var/run/docker.sock` недоступен текущему пользователю (`permission denied`), поэтому реальная сборка Docker-образа и запуск контейнера локально не выполнялись. Проверены `Dockerfile`, `.dockerignore` (исключён `tests/`), локальные production-сборки `frontend` и `backend`, а также синтаксис `update.sh`.
2. **Кроссбраузерность Firefox и WebKit:** в кэше Playwright (`/home/sysadmin/.cache/ms-playwright/`) установлен только Chromium (`chromium-1255` / `155.0.8059.79`); бинарники Playwright Firefox и WebKit не установлены, поэтому все автоматизированные и покадровые проверки выполнены в Chromium. В Firefox и WebKit поведение SVG SMIL `<animate attributeName="d">` внутри `<clipPath>` рекомендуется дополнительно визуально проверить вручную.
3. **Живая панель Remnawave 2.8.0:** тестирование выполнено с локальным mock-сервером, совместимым с контрактом Remnawave 2.8.0; живой удалённый сервер и панель не затрагивались.

### Непроверенные инфраструктурные гипотезы возможных расхождений после деплоя
Если после развёртывания на боевом сервере анимации будут вести себя иначе, чем в проверенной локальной production-сборке, вероятными инфраструктурными причинами могут быть:
1. **Агрессивное кеширование `index.html` или старых CSS/JS-бандлов на уровне Nginx / Cloudflare / CDN:** старый `index.html` может ссылаться на устаревший `index-*.css` (со сломанными хешами `@keyframes` до исправления).
2. **Устаревший Docker-слой или кэш при `docker build`:** сборка образа с устаревшим кэшем слоя `frontend-build` без пересборки `frontend/dist`.
3. **Политики CSP (`Content-Security-Policy`) на reverse proxy:** строгий CSP без `'unsafe-inline'` для встроенных `style` (если инжектируются внешними прокси) или блокировка `data:` SVG-иконок.
4. **Системная настройка ОС пользователя «Уменьшить движение» (`prefers-reduced-motion: reduce`):** намеренно отключает бесконечные декоративные и волновые анимации в соответствии со стандартом доступности.


---

## Этап 10 (Глубокий Code Review, установка mattpocock/skills, диагностика и исправление 502)

### 1. Установка и настройка `mattpocock/skills`
- Установлены релевантные engineering-skills из `https://github.com/mattpocock/skills` через официальный CLI (`npx skills@latest add mattpocock/skills -p -a antigravity -s setup-matt-pocock-skills diagnosing-bugs code-review tdd codebase-design --copy --no-telemetry -y`) в `.agents/skills/` (зафиксировано в `skills-lock.json`).
- Выполнен repo-level setup (`setup-matt-pocock-skills`):
  - Создан `AGENTS.md` с секцией `## Agent skills`.
  - Созданы `docs/agents/issue-tracker.md` (локальный трекер `.scratch/`, т.к. `gh` CLI не установлен в среде; можно переключить на GitHub Issues после установки `gh`) и `docs/agents/domain.md` (single-context domain docs).
  - Обновлены `.gitignore` (добавлен `/.scratch/`) и `.dockerignore` (исключены `.agents`, `AGENTS.md`, `docs`, `.scratch`, `skills-lock.json`).

### 2. Сравнение форка с upstream (`remnawave/subscription-page`) и Two-Axis Code Review
- **Сравнение с `v8.0.1` (`9045728`, последний коммит upstream `main`):** до этого этапа `git diff 9045728..HEAD -- backend/` был полностью пуст — все изменения форка находились в `frontend/`, `Dockerfile` (стадия `frontend-build`), `.dockerignore`, `update.sh`, `Makefile`, `tests/animations/` и документации.
- **Сравнение `v7.2.6` (`5fefecd`, типичный образ для Remnawave 2.8.0) → `v8.0.1` (`9045728`, база форка):** рефакторинг `v8.0.0` (`65e2b5d`, `eeb81f5`, `a9c8c2e`, `3888602`) и `v7.2.6` (`0ce4588`, `70dc206`) внёс конкретные регрессии и дефекты в логику выдачи подписок и работу за DDoS-защитой / многоступенчатым reverse proxy.
- **Two-Axis Review (`code-review`):**
  - **Standards:** замечаний по кастомным компонентам `frontend/` и новым модулям `backend/` нет; отмечены upstream-особенности: `backend/.oxlintrc.json` ссылается на неустановленный `eslint-plugin-perfectionist`, `main.page.connector.tsx` содержит 1 upstream warning `set-state-in-effect`, в upstream есть открытый security PR #62 (`axios` 1.18.1 → 1.20.0, `proxy-addr` 2.0.7 → 2.0.8, `follow-redirects` 1.16.0 → 1.16.1 — не менялся в рамках данного ревью для минимизации diff).
  - **Spec:** визуальный дизайн Bento Grid, анимации, локализация, динамическая конфигурация из панели Remnawave 2.8.0 и контракт `update.sh`/`Dockerfile` полностью сохранены.

### 3. Установленные первопричины 502 за DDoS-защитой (подтверждены экспериментально в RED-фазе)
1. **Регрессия `v8.0.0` в `headerFilterMiddleware` (`backend/src/common/middlewares/header-filter.middleware.ts`):**
   - Вызывал `req.socket?.destroy()` (TCP RST → **502 Bad Gateway** на прокси/DDoS-защите) при отсутствии заголовка `User-Agent` (в `v7.2.6` такие запросы обслуживались штатно).
   - Глобально удалял `host`, `x-forwarded-*`, `cf-*`, `x-real-ip` из `req.headers` **до** передачи их в Remnawave SRR (`POST /api/subscriptions/subpage-config/:shortUuid`), что ломало правила SRR по заголовкам (отказ SRR также сбрасывал сокет → **502**).
2. **Жёсткая проверка `X-Forwarded-Proto === 'https'` в `proxyCheckMiddleware` (`backend/src/common/middlewares/proxy-check.middleware.ts`):**
   - За двухступенчатой цепочкой `DDoS-защита → Nginx/Caddy → subpage` значения `X-Forwarded-Proto: https, https`, `HTTPS`, `X-Forwarded-Scheme: https` или RFC 7239 `Forwarded: for=...;proto=https` отвергались через `res.socket?.destroy()` → **502**.
3. **Отсутствие `keepAliveTimeout` / `headersTimeout` на Node HTTP-сервере (`backend/src/main.ts`, upstream #47):**
   - Дефолт Node.js `keepAliveTimeout = 5000ms` меньше keep-alive таймаута DDoS-защиты/Nginx/Caddy (60–75s), что вызывает гонку `upstream prematurely closed connection` → **502**.
4. **Дефекты `AxiosService` (`backend/src/common/axios/axios.service.ts` + `ignored-headers.constant.ts`):**
   - `x-subpage-version` всегда отправлялся как `undefined` (`this.subpageVersion` задавался в `onModuleInit()` уже после `axios.create()`).
   - В `getSubscription()` не фильтровались клиентские `cookie` (`__ddg1_`, `cf_clearance` и т.д. — при этом перезаписывался `EGAMES_COOKIE`) и прокси-заголовки (`x-forwarded-host`, `x-forwarded-port`, `via`, `cdn-loop`, `cf-visitor`, `cf-ipcountry`, `dguard-*`, `x-ddos-*`).
   - В фильтрации ответных заголовков панели в `v8.0.0` пропал `.toLowerCase()` и не исключались `set-cookie`, `via`, `date`, `content-encoding`, `proxy-connection`.
   - Ошибки `404` и `5xx`/таймаут панели сливались в единый `null` со сбросом сокета.
5. **Безусловный `socket.destroy()` на всех отказах (upstream #40/#59/PR #63):**
   - Защита по умолчанию сохранена (`DROP_REJECTED_REQUESTS=true`), добавлен опциональный режим `DROP_REJECTED_REQUESTS=false` для сред, где DDoS-защита трактует сброс сокета как 502 (возвращаются корректные HTTP-коды `400`/`403`/`404`/`502`/`504` с различением 404 панели и 502/504 сбоя/таймаута).
6. **Баг `ConditionalModule` в `backend/src/app.module.ts`:**
   - Строковая форма `ConditionalModule.registerWhen(MarzbanModule, 'MARZBAN_LEGACY_LINK_ENABLED')` регистрировала `MarzbanModule` даже когда переменная не задана (`undefined !== 'false'`). Исправлено на явную проверку `=== 'true'`.

### 4. Внесённые исправления
- `backend/src/common/utils/reject-request.ts`, `backend/src/common/utils/index.ts`, `backend/src/common/types/command-response.type.ts`
- `backend/src/common/config/app-config/config.schema.ts` (`DROP_REJECTED_REQUESTS`, `HTTP_KEEP_ALIVE_TIMEOUT_MS`, `PANEL_REQUEST_TIMEOUT_MS`, `FRONTEND_DIST_PATH`)
- `backend/src/common/constants/ignored-headers.constant.ts` (`isIgnoredOutboundHeader`, `isIgnoredResponseHeader`)
- `backend/src/common/middlewares/proxy-check.middleware.ts`, `backend/src/common/middlewares/header-filter.middleware.ts`, `backend/src/common/middlewares/check-assets-cookie.middleware.ts`
- `backend/src/common/exception/not-found-exception.filter.ts`, `backend/src/modules/subscription/middlewares/client-type.middleware.ts`, `backend/src/modules/marzban/marzban.middleware.ts`
- `backend/src/common/axios/axios.service.ts`, `backend/src/modules/subscription/subscription.service.ts`, `backend/src/modules/webpage/webpage.service.ts`
- `backend/src/app.module.ts`, `backend/src/main.ts`, `backend/src/common/utils/startup-app/get-assets-path.ts`
- `Dockerfile` (явный `NODE_ENV=production` для `backend-build` и `COPY backend/.npmrc`), `.env.sample`, `README.md`, `Makefile`
- `tests/backend/subscription-delivery.test.mjs` — 10 интеграционных регрессионных тестов против реального собранного `backend/dist/main.js` и mock-панели Remnawave 2.8.0.

### 5. Результаты проверок (Этап 10)
| Проверка | Статус | Команда / результат |
|---|---|---|
| RED-фаза (до исправлений) | Подтверждена | `TEST_LEGACY_FS_PRELOAD=1 node --test tests/backend/subscription-delivery.test.mjs` → **4 passed / 6 failed** |
| Backend typecheck + build | Пройдена | `cd backend && npm run typecheck && NODE_ENV=production npm run build` (0 errors, Rspack 4.92s) |
| GREEN-фаза (после исправлений) | Пройдена | `node --test tests/backend/subscription-delivery.test.mjs` → **10 / 10 passed (0 failed)** |
| `nf3` trace (Docker runtime) | Пройдена | `traceNodeModules` в изолированной temp-директории: 166 пакетов (`@nestjs/platform-express`, `axios` включены) |
| Frontend typecheck + lint + build | Пройдена | `cd frontend && npm run typecheck && npm run lint && npm run start:build` (0 errors, 1 upstream warning, build 3.82s) |
| Playwright-аудит анимаций | Пройдена | `AUDIT_PHASE=after node --test tests/animations/animation-audit.test.mjs` → **11 / 11 passed (0 failed)** |
| `update.sh` синтаксис | Пройдена | `bash -n update.sh` (exit 0) |

### 6. Ограничения проверки (честная фиксация)
- В текущей среде по-прежнему нет доступа к `/var/run/docker.sock` и живому продакшен-серверу за DDoS-защитой. Все сетевые и прокси-сценарии верифицированы интеграционными тестами против реального собранного `backend/dist/main.js` и mock-панели Remnawave 2.8.0; после деплоя на сервере рекомендуется проверить `docker logs remnawave-subscription-page`, выставить `TRUST_PROXY=2` (или CIDR прокси) и при необходимости `DROP_REJECTED_REQUESTS=false`.
