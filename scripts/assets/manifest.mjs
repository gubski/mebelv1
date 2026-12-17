// Что входит в базовый пакет моделей и материалов. Всё — CC0 (можно бесплатно, в том числе в коммерции):
// модели и часть материалов — Poly Haven (polyhaven.com), остальные материалы — ambientCG (ambientcg.com).
// Сам пакет в репозиторий не кладём: его собирает scripts/assets/build-pack.mjs (локально и в CI).

// place: floor — на пол, wall — на стену, ceiling — к потолку, top — на столешницу/полку (свободно, на высоте)
export const MODELS = [
  // стулья и кресла
  ['dining_chair_02', 'Стул обеденный', 'Стулья и кресла', 'floor'],
  ['painted_wooden_chair_01', 'Стул деревянный', 'Стулья и кресла', 'floor'],
  ['gallinera_chair', 'Стул плетёный', 'Стулья и кресла', 'floor'],
  ['bar_chair_round_01', 'Стул барный', 'Стулья и кресла', 'floor'],
  ['painted_wooden_stool', 'Табурет', 'Стулья и кресла', 'floor'],
  ['folding_wooden_stool', 'Табурет складной', 'Стулья и кресла', 'floor'],
  ['ArmChair_01', 'Кресло мягкое', 'Стулья и кресла', 'floor'],
  ['GreenChair_01', 'Кресло зелёное', 'Стулья и кресла', 'floor'],
  ['modern_arm_chair_01', 'Кресло современное', 'Стулья и кресла', 'floor'],
  ['mid_century_lounge_chair', 'Кресло для отдыха', 'Стулья и кресла', 'floor'],
  ['Ottoman_01', 'Пуф', 'Стулья и кресла', 'floor'],
  // диваны
  ['Sofa_01', 'Диван двухместный', 'Диваны', 'floor'],
  ['sofa_02', 'Диван', 'Диваны', 'floor'],
  ['sofa_03', 'Диван большой', 'Диваны', 'floor'],
  // столы
  ['round_wooden_table_02', 'Стол круглый обеденный', 'Столы', 'floor'],
  ['wooden_table_02', 'Стол обеденный', 'Столы', 'floor'],
  ['gallinera_table', 'Стол небольшой', 'Столы', 'floor'],
  ['modern_coffee_table_01', 'Журнальный столик', 'Столы', 'floor'],
  ['modern_coffee_table_02', 'Журнальный столик квадратный', 'Столы', 'floor'],
  ['coffee_table_round_01', 'Журнальный столик круглый', 'Столы', 'floor'],
  ['industrial_coffee_table', 'Столик лофт', 'Столы', 'floor'],
  ['side_table_01', 'Приставной столик', 'Столы', 'floor'],
  ['side_table_tall_01', 'Столик высокий', 'Столы', 'floor'],
  // хранение
  ['modern_wooden_cabinet', 'Комод-буфет', 'Хранение', 'floor'],
  ['drawer_cabinet', 'Комод с ящиками', 'Хранение', 'floor'],
  ['wooden_display_shelves_01', 'Стеллаж-витрина', 'Хранение', 'floor'],
  ['steel_frame_shelves_03', 'Стеллаж металлический', 'Хранение', 'floor'],
  // свет
  ['modern_ceiling_lamp_01', 'Светильник подвесной', 'Свет', 'ceiling'],
  ['Chandelier_01', 'Люстра', 'Свет', 'ceiling'],
  ['Chandelier_02', 'Люстра классическая', 'Свет', 'ceiling'],
  ['Chandelier_03', 'Люстра с подвесками', 'Свет', 'ceiling'],
  ['hanging_industrial_lamp', 'Светильник лофт', 'Свет', 'ceiling'],
  ['lantern_chandelier_01', 'Люстра-фонарь', 'Свет', 'ceiling'],
  ['industrial_wall_lamp', 'Бра лофт', 'Свет', 'wall'],
  ['industrial_wall_sconce', 'Бра', 'Свет', 'wall'],
  ['vintage_oil_lamp', 'Лампа настольная', 'Свет', 'top'],
  // декор
  ['potted_plant_01', 'Растение в горшке большое', 'Декор', 'floor'],
  ['potted_plant_02', 'Растение в горшке', 'Декор', 'floor'],
  ['potted_plant_04', 'Растение маленькое', 'Декор', 'top'],
  ['ceramic_vase_01', 'Ваза керамическая', 'Декор', 'top'],
  ['ceramic_vase_02', 'Ваза низкая', 'Декор', 'top'],
  ['ceramic_vase_03', 'Ваза высокая', 'Декор', 'top'],
  ['ceramic_vase_04', 'Ваза округлая', 'Декор', 'top'],
  ['brass_vase_01', 'Ваза латунная', 'Декор', 'top'],
  ['antique_ceramic_vase_01', 'Ваза расписная', 'Декор', 'top'],
  ['throw_pillows_01', 'Подушки', 'Декор', 'top'],
  ['decorative_book_set_01', 'Книги', 'Декор', 'top'],
  ['wicker_basket_02', 'Корзина плетёная', 'Декор', 'top'],
  ['alarm_clock_01', 'Часы-будильник', 'Декор', 'top'],
  ['concrete_cat_statue', 'Статуэтка кот', 'Декор', 'top'],
  ['hanging_picture_frame_01', 'Картина', 'Декор', 'wall'],
  ['hanging_picture_frame_02', 'Картина горизонтальная', 'Декор', 'wall'],
  ['hanging_picture_frame_03', 'Картина маленькая', 'Декор', 'wall'],
  ['ornate_mirror_01', 'Зеркало в раме', 'Декор', 'wall'],
  // кухня
  ['tea_set_01', 'Чайный сервиз', 'Кухня', 'top'],
  ['wooden_bowl_01', 'Миска деревянная', 'Кухня', 'top'],
  ['wooden_cutting_board', 'Разделочная доска', 'Кухня', 'top'],
  ['jug_01', 'Кувшин', 'Кухня', 'top'],
  ['metal_jug', 'Кувшин металлический', 'Кухня', 'top'],
  ['pot_enamel_01', 'Кастрюля эмалированная', 'Кухня', 'top'],
  ['wine_bottles_01', 'Бутылки', 'Кухня', 'top'],
];

// материалы Poly Haven: размер плитки текстуры берём из их данных (мм)
export const PH_MATERIALS = [
  ['velour_velvet', 'Велюр', 'Ткани'], ['wool_boucle', 'Букле', 'Ткани'], ['rough_linen', 'Лён', 'Ткани'],
  ['ribbed_corduroy', 'Вельвет', 'Ткани'], ['poly_wool_herringbone', 'Шерсть ёлочка', 'Ткани'], ['scuba_suede', 'Замша', 'Ткани'],
  ['quatrefoil_jacquard_fabric', 'Жаккард', 'Ткани'], ['fabric_pattern_07', 'Ткань с узором', 'Ткани'], ['cotton_jersey', 'Трикотаж', 'Ткани'],
  ['leather_white', 'Кожа белая', 'Кожа'], ['brown_leather', 'Кожа коричневая', 'Кожа'], ['fabric_leather_02', 'Экокожа', 'Кожа'],
  ['rectangular_parquet', 'Паркет', 'Полы'], ['diagonal_parquet', 'Паркет диагональный', 'Полы'], ['laminate_floor_02', 'Ламинат', 'Полы'],
  ['plank_flooring_02', 'Доска пола', 'Полы'], ['marble_01', 'Мрамор плитка', 'Камень'], ['terrazzo_tiles', 'Терраццо плитка', 'Плитка'],
  ['grey_cartago_01', 'Керамогранит серый', 'Плитка'], ['interior_tiles', 'Плитка настенная', 'Плитка'],
  ['white_stucco', 'Штукатурка белая', 'Стены'], ['plastered_wall_04', 'Штукатурка', 'Стены'], ['smooth_concrete_floor', 'Бетон гладкий', 'Стены'],
];

// материалы ambientCG: по запросу берём самые популярные; tile — размер текстуры в мм (у них не указан)
export const ACG = [
  { q: 'marble', n: 18, cat: 'Камень', tile: 2400, ru: 'Мрамор' },
  { q: 'onyx', n: 4, cat: 'Камень', tile: 2400, ru: 'Оникс' },
  { q: 'travertine', n: 4, cat: 'Камень', tile: 2000, ru: 'Травертин' },
  { q: 'terrazzo', n: 5, cat: 'Плитка', tile: 1500, ru: 'Терраццо' },
  { q: 'wood', n: 18, cat: 'Дерево', tile: 1200, ru: 'Дерево', id: /^Wood\d/ },
  { q: 'woodfloor', n: 6, cat: 'Полы', tile: 2000, ru: 'Паркет', id: /^WoodFloor/ },
  { q: 'metal', n: 12, cat: 'Металл', tile: 600, ru: 'Металл', id: /^Metal\d/ },
  { q: 'fabric', n: 10, cat: 'Ткани', tile: 400, ru: 'Ткань', id: /^Fabric/ },
  { q: 'leather', n: 5, cat: 'Кожа', tile: 400, ru: 'Кожа', id: /^Leather/ },
  { q: 'concrete', n: 5, cat: 'Стены', tile: 2000, ru: 'Бетон', id: /^Concrete/ },
  { q: 'plaster', n: 4, cat: 'Стены', tile: 2000, ru: 'Штукатурка', id: /^Plaster/ },
  { q: 'tiles', n: 12, cat: 'Плитка', tile: 1200, ru: 'Плитка', id: /^Tiles\d/ },
];

// панорамы освещения (HDRI) для реалистичного света
export const HDRIS = [
  ['brown_photostudio_02', 'Фотостудия'], ['studio_small_09', 'Студия светлая'], ['cayley_interior', 'Интерьер дневной'], ['fireplace', 'Интерьер вечерний'],
];
