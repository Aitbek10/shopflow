"""English texts of the demo catalog (``app.initial_data`` has the Russian ones).

Every text of the demo catalog must be here: ``tests/test_translations.py`` checks it.
"""

from typing import NamedTuple


class EnglishTexts(NamedTuple):
    name: str
    description: str


# By slug.
CATEGORIES_EN: dict[str, EnglishTexts] = {
    "smartphones": EnglishTexts("Smartphones", "Smartphones for any budget."),
    "laptops": EnglishTexts("Laptops", "Laptops for work, study and games."),
    "audio": EnglishTexts("Audio", "Headphones and portable speakers."),
    "smart-home": EnglishTexts("Smart home", "Devices for a smart home."),
}

PRODUCTS_EN: dict[str, EnglishTexts] = {
    "nova-x-128gb": EnglishTexts(
        "Nova X Smartphone 128 GB",
        "6.5-inch 120 Hz AMOLED display, 8 GB RAM, 128 GB storage, 5000 mAh battery.",
    ),
    "nova-x-pro-256gb": EnglishTexts(
        "Nova X Pro Smartphone 256 GB",
        "Flagship 200 MP camera, 12 GB RAM, 256 GB storage, 67 W fast charging.",
    ),
    "lumen-s-64gb": EnglishTexts(
        "Lumen S Smartphone 64 GB",
        "A compact smartphone with a 6.1-inch display, NFC and two SIM cards.",
    ),
    "vega-14": EnglishTexts(
        "Vega 14 Laptop",
        "A light 1.2 kg laptop: 14-inch IPS display, 16 GB RAM, 512 GB SSD, "
        "up to 12 hours of battery life.",
    ),
    "vega-pro-16": EnglishTexts(
        "Vega Pro 16 Laptop",
        "16-inch 2.5K display, 32 GB RAM, 1 TB SSD, aluminium body.",
    ),
    "orion-15": EnglishTexts(
        "Orion 15 Gaming Laptop",
        "15.6-inch 165 Hz display, dedicated graphics, 16 GB RAM, 1 TB SSD. "
        "Temporarily out of stock.",
    ),
    "wave-tws": EnglishTexts(
        "Wave TWS Wireless Earbuds",
        "Active noise cancellation, up to 30 hours with the case, IPX4 water resistance.",
    ),
    "bassline-700": EnglishTexts(
        "Bassline 700 On-Ear Headphones",
        "Bluetooth 5.3, powerful bass, foldable design, up to 50 hours of battery life.",
    ),
    "boom-mini": EnglishTexts(
        "Boom Mini Portable Speaker",
        "A compact 10 W speaker with IP67 water resistance.",
    ),
    "domo-voice": EnglishTexts(
        "Domo Voice Smart Speaker",
        "Voice assistant, smart home control, music and alarms.",
    ),
    "lumi-e27": EnglishTexts(
        "Lumi E27 Smart Bulb",
        "An E27 Wi-Fi bulb with 16 million colours, dimming and schedules.",
    ),
    "plug-wifi": EnglishTexts(
        "Plug Wi-Fi Smart Plug",
        "Power control from your phone, timers and energy monitoring.",
    ),
}

# Names and values of the specifications, by the Russian text.
SPEC_TEXTS_EN: dict[str, str] = {
    # names
    "Экран": "Display",
    "Процессор": "Processor",
    "Оперативная память": "RAM",
    "Встроенная память": "Storage",
    "Основная камера": "Main camera",
    "Аккумулятор": "Battery",
    "Вес": "Weight",
    "Накопитель": "Drive",
    "Видеокарта": "Graphics",
    "Время работы": "Battery life",
    "Тип": "Type",
    "Подключение": "Connectivity",
    "Шумоподавление": "Noise cancellation",
    "Защита от воды": "Water resistance",
    "Питание": "Power",
    "Управление": "Control",
    # displays
    '6,5" AMOLED, 120 Гц': '6.5" AMOLED, 120 Hz',
    '6,7" AMOLED, 120 Гц': '6.7" AMOLED, 120 Hz',
    '6,1" IPS, 60 Гц': '6.1" IPS, 60 Hz',
    '14" IPS, 1920×1200': '14" IPS, 1920×1200',
    '16" IPS, 2560×1600': '16" IPS, 2560×1600',
    '15,6" IPS, 165 Гц': '15.6" IPS, 165 Hz',
    # processors, memory, graphics
    "8 ядер, до 2,4 ГГц": "8 cores, up to 2.4 GHz",
    "8 ядер, до 3,0 ГГц": "8 cores, up to 3.0 GHz",
    "8 ядер, до 2,0 ГГц": "8 cores, up to 2.0 GHz",
    "8 ядер, до 4,4 ГГц": "8 cores, up to 4.4 GHz",
    "12 ядер, до 4,8 ГГц": "12 cores, up to 4.8 GHz",
    "8 ядер, до 4,6 ГГц": "8 cores, up to 4.6 GHz",
    "4 ГБ": "4 GB",
    "8 ГБ": "8 GB",
    "12 ГБ": "12 GB",
    "16 ГБ": "16 GB",
    "32 ГБ": "32 GB",
    "64 ГБ": "64 GB",
    "128 ГБ": "128 GB",
    "256 ГБ": "256 GB",
    "SSD 512 ГБ": "512 GB SSD",
    "SSD 1 ТБ": "1 TB SSD",
    "Встроенная": "Integrated",
    "Дискретная, 8 ГБ": "Dedicated, 8 GB",
    # cameras
    "13 Мп": "13 MP",
    "50 Мп": "50 MP",
    "200 Мп": "200 MP",
    # batteries and power
    "4000 мА·ч": "4000 mAh",
    "5000 мА·ч": "5000 mAh",
    "5000 мА·ч, зарядка 67 Вт": "5000 mAh, 67 W charging",
    "До 5 часов": "Up to 5 hours",
    "До 10 часов": "Up to 10 hours",
    "До 12 часов": "Up to 12 hours",
    "До 50 часов": "Up to 50 hours",
    "До 30 часов с кейсом": "Up to 30 hours with the case",
    "От сети, адаптер 15 Вт": "Mains, 15 W adapter",
    "От сети 220 В": "Mains, 220 V",
    # types
    "Внутриканальные, беспроводные (TWS)": "In-ear, true wireless (TWS)",
    "Накладные, складные": "On-ear, foldable",
    "Портативная колонка, 10 Вт": "Portable speaker, 10 W",
    "Умная колонка с голосовым ассистентом": "Smart speaker with a voice assistant",
    "Умная лампа E27, 9 Вт, 16 млн цветов": "E27 smart bulb, 9 W, 16 million colours",
    "Умная розетка, до 16 А": "Smart plug, up to 16 A",
    # connections, protection, control
    "Bluetooth 5.3": "Bluetooth 5.3",
    "Bluetooth 5.3, кабель 3,5 мм": "Bluetooth 5.3, 3.5 mm cable",
    "Wi-Fi 2,4/5 ГГц, Bluetooth 5.0": "Wi-Fi 2.4/5 GHz, Bluetooth 5.0",
    "Wi-Fi 2,4 ГГц": "Wi-Fi 2.4 GHz",
    "Активное": "Active",
    "Пассивное": "Passive",
    "Нет": "None",
    "IPX4": "IPX4",
    "IP67": "IP67",
    "Голосом и из приложения": "By voice and from the app",
    "Приложение, расписания, голосовые команды": "App, schedules, voice commands",
    "Приложение, таймеры, учёт энергопотребления": "App, timers, energy monitoring",
    # weights
    "189 г": "189 g",
    "205 г": "205 g",
    "168 г": "168 g",
    "1,2 кг": "1.2 kg",
    "1,9 кг": "1.9 kg",
    "2,3 кг": "2.3 kg",
    "48 г с кейсом": "48 g with the case",
    "220 г": "220 g",
    "290 г": "290 g",
    "450 г": "450 g",
    "60 г": "60 g",
    "85 г": "85 g",
}
