export const SCHEDULE_CATEGORIES = [
  'ФОКУС',
  'ДИСЦИПЛИНА',
  'ЗДОРОВЬЕ',
  'ОБУЧЕНИЕ',
  'ОПЕРАЦИИ',
];

export const MINIMAL_SLOT_PRESETS = [
  { label: 'Подъем', title: 'Подъем и утренний протокол', durationMin: 30, category: 'ДИСЦИПЛИНА' },
  { label: 'Еда', title: 'Прием пищи', durationMin: 30, category: 'ЗДОРОВЬЕ' },
  { label: 'Зал', title: 'Зал / Тренировка', durationMin: 90, category: 'ЗДОРОВЬЕ' },
  { label: 'Фокус', title: 'Глубокий фокус / Работа', durationMin: 90, category: 'ФОКУС' },
  { label: 'Чтение', title: 'Чтение', durationMin: 45, category: 'ОБУЧЕНИЕ' },
  { label: 'Прогулка', title: 'Прогулка на воздухе', durationMin: 40, category: 'ЗДОРОВЬЕ' },
  { label: 'Отбой', title: 'План на завтра и отбой', durationMin: 30, category: 'ДИСЦИПЛИНА' },
];

export const MINIMAL_DAY_SKELETON = [
  { title: 'Подъем и утренний протокол', start_time: '07:00', end_time: '07:30', category: 'ДИСЦИПЛИНА' },
  { title: 'Завтрак / Еда', start_time: '07:45', end_time: '08:15', category: 'ЗДОРОВЬЕ' },
  { title: 'Глубокий фокус / Работа', start_time: '09:00', end_time: '11:00', category: 'ФОКУС' },
  { title: 'Обед / Еда', start_time: '13:00', end_time: '13:30', category: 'ЗДОРОВЬЕ' },
  { title: 'Зал / Тренировка', start_time: '18:00', end_time: '19:30', category: 'ЗДОРОВЬЕ' },
  { title: 'Чтение', start_time: '21:00', end_time: '21:45', category: 'ОБУЧЕНИЕ' },
  { title: 'План на завтра и отбой', start_time: '22:45', end_time: '23:15', category: 'ДИСЦИПЛИНА' },
];
