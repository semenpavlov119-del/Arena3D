# standalone — 8 отдельных FBX

Модели, выбранные для игры. Экспортированы из витрины `Weapons_Showcase.blend`
и проверены импортом в Blender 5.1.

| Файл | Категория | Меш | Вершин | Материалы |
|---|---|---|---|---|
| `AssaultRifle2_1.fbx` | rifle | 1 | 1017 | 3 |
| `Pistol_1.fbx` | pistol | 1 | 580 | 5 |
| `Shotgun_2.fbx` | shotgun | 1 | 410 | 5 |
| `SniperRifle_3.fbx` | sniper | 1 | 908 | 5 |
| `SubmachineGun_2.fbx` | machinegun | 1 | 760 | 4 |
| `grenade_frag_west.fbx` | grenade | 1 | 1012 | 4 |
| `plasma_power_gun.fbx` | plasma | 1 | 6884 | 2 |
| `railgun_coilgun.fbx` | railgun | 1 | 23848 | 9 |

## Важно

- **Текстурных карт нет** — только однотонные материалы (flat colors).
  Так задумано в исходных паках Quaternius / Poly Pizza.
- Модели нормализованы: длина по самой длинной оси ≈ **1.5 м**,
  начало координат — **центр снизу** (ставить на пол/`y = 0`).
- Масштаб импорта — **1**.

## Импорт

- **Unity**: перетащить `.fbx` в `Assets/`, Scale Factor = 1.
  Материалы приедут как Standard с цветом из Base Color.
- **Unreal**: Import → FBX, Import Uniform Scale = 1,
  включить Import Materials.
- **Godot**: `.fbx` импортируется напрямую (или конвертировать в `.glb`).

Исходные копии всех 102 моделей: `..\backup\fbx\`.
