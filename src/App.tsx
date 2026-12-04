import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Router as WouterRouter, useLocation } from 'wouter';
import { useHashLocation } from 'wouter/use-hash-location';
import { copyText, isShareCancel, saveBackupFile } from '@/lib/native';
import { avatarUrl, getAccount, getMyProfile, hasSession, rpc, signInWithPassword, syncStats, updateAccount, uploadAvatar, type Account } from '@/lib/cloud';
import { Activity, ArrowLeft, Check, ChevronRight, Download, FolderPlus, Languages, Moon, Ruler, Settings as SettingsIcon, ShieldCheck, Sun, Trash2, TrendingUp, Trophy, UserPlus, Camera, Upload, X, Copy, ClipboardPaste } from 'lucide-react';
import { ErrorBoundary } from '@/components/error-boundary';

type Language = 'en' | 'ru' | 'tr' | 'es' | 'fr';
type Gender = 'male' | 'female' | 'unspecified';
type Theme = 'light' | 'dark';
type Measurements = { weight: number | null; height: number | null; neck: number | null; waist: number | null; hip: number | null; chest: number | null; shoulder: number | null; arm: number | null; legs: number | null };
type RecordItem = { id: string; createdAt: string; values: Measurements };
type Settings = { gender: Gender; language: Language; theme: Theme };
type Backup = { version: 1; exportedAt: string; records: RecordItem[]; settings: Settings };

const STORAGE_RECORDS = 'fitness-recorder.records.v1';
const STORAGE_SETTINGS = 'fitness-recorder.settings.v1';
const STORAGE_TREND = 'fitness-recorder.trend-metric.v1';
const fieldKeys = ['weight', 'height', 'neck', 'waist', 'hip', 'chest', 'shoulder', 'arm', 'legs'] as const;
type FieldKey = typeof fieldKeys[number];

const words: Record<Language, Record<string, string>> = {
  en: {
    brand: 'Fitness Recorder', subbrand: 'PERSONAL FITNESS JOURNAL', navJournal: 'My journal', navSettings: 'Settings', private: 'Your records stay on this device.', breadcrumbJournal: 'YOUR JOURNAL', breadcrumbSettings: 'PREFERENCES', breadcrumbDetail: 'MEASUREMENT FOLDER',
    today: 'A little more in tune.', greeting: 'Your body, over time.', dashboardIntro: 'A private place to notice patterns, keep your own pace, and return whenever you’re ready.', latestLevel: 'LATEST RECORD · LEVEL', noScore: 'Your level will appear when a record has the measurements needed for an estimate.', latestPss: 'LATEST PSS', score: 'PSS', folders: 'Measurement folders', newestFirst: 'NEWEST FIRST', newRecord: 'New folder', noRecordsTitle: 'A good place to begin.', noRecords: 'Create your first dated folder and add whichever measurements you have today. One is enough to save.', createFolder: 'Create a folder', record: 'record', records: 'records', measurements: 'measurements',
    settingsTitle: 'Your preferences', settingsLead: 'A few choices that make this journal yours.', profile: 'Personal details', profileCopy: 'Used only to choose the right body-fat estimate equation. Change it any time.', gender: 'Gender', unspecified: 'Not specified', male: 'Male', female: 'Female', language: 'Language', languageCopy: 'All app text will use your selected language.', backup: 'Your data, your hands', backupCopy: 'Everything is stored locally in this browser. Export a portable backup or restore one you saved earlier.', download: 'Download JSON backup', restore: 'Restore from backup', backupTip: 'Restoring replaces current folders and preferences. You’ll be asked before anything changes.', dataLocal: 'Stored on this device only', saved: 'Saved on this device', invalidBackup: 'That file is not a valid Fitness Recorder backup. Nothing was changed.', restoreConfirm: 'This will replace all current records and preferences with the backup. Continue?', backupRestored: 'Backup restored successfully.', backupDownloaded: 'Backup downloaded.', backupFormat: 'Fitness Recorder backup · version 1',
    newFolder: 'New measurement folder', editFolder: 'Edit measurements', folderCopy: 'Your folder is dated automatically using the day it was created.', editCopy: 'Update the measurements recorded in this folder.', saveFolder: 'Save folder', saveChanges: 'Save changes', cancel: 'Cancel', atLeastOne: 'Add at least one measurement to save this folder.', invalidNumber: 'Use a positive number with up to two decimal places.', delete: 'Delete folder', deleteTitle: 'Delete this folder?', deleteCopy: 'This folder and its measurements will be permanently removed from this device.', keepFolder: 'Keep folder', confirmDelete: 'Delete permanently', folder: 'Folder', edit: 'Edit', back: 'Back to journal', recorded: 'RECORDED', measurementList: 'Measurements', estimates: 'Body composition estimates', estimateNote: 'These calculations are estimates, not medical advice. Circumference equations can differ from direct measurement.',
    weight: 'Weight', height: 'Height', neck: 'Neck', waist: 'Waist', hip: 'Hip', chest: 'Chest', shoulder: 'Shoulder', kg: 'kg', cm: 'cm', fat: 'Estimated FAT %', normalized: 'Normalized FFMI', pss: 'PSS', scoreOnly: 'Score', notAvailable: 'Not available yet', navyEstimate: 'U.S. Navy estimate', needInputs: 'To estimate this score, add', needGender: 'choose a gender in settings', needWeight: 'weight', needHeight: 'height', needNeck: 'neck', needWaist: 'waist', needHip: 'hip circumference', and: 'and', level: 'LEVEL', noLevel: 'Score recorded · no level below 31', beginner: 'Beginner', basic: 'Basic athlete', intermediate: 'Intermediate athlete', advanced: 'Advanced athlete', professional: 'Professional athlete', peak: 'Natural PEAK', femaleEquation: 'female circumference inputs', bodyfatUnavailable: 'Select male or female in settings to use the Navy estimate.', openFolder: 'Open measurement folder', deleteError: 'Could not read this file.',
  },
  ru: {
    brand: 'Fitness Recorder', subbrand: 'ЛИЧНЫЙ ФИТНЕС-ДНЕВНИК', navJournal: 'Мой дневник', navSettings: 'Настройки', private: 'Записи хранятся только на этом устройстве.', breadcrumbJournal: 'ВАШ ДНЕВНИК', breadcrumbSettings: 'НАСТРОЙКИ', breadcrumbDetail: 'ПАПКА ИЗМЕРЕНИЙ',
    today: 'Лучше чувствовать себя.', greeting: 'Ваше тело — в динамике.', dashboardIntro: 'Личное пространство, чтобы замечать изменения в своём ритме и возвращаться, когда удобно.', latestLevel: 'ПОСЛЕДНЯЯ ЗАПИСЬ · УРОВЕНЬ', noScore: 'Уровень появится, когда в записи будут данные для оценки.', latestPss: 'ПОСЛЕДНИЙ PSS', score: 'PSS', folders: 'Папки измерений', newestFirst: 'СНАЧАЛА НОВЫЕ', newRecord: 'Новая папка', noRecordsTitle: 'Хорошее начало.', noRecords: 'Создайте первую папку с датой и добавьте любые измерения. Для сохранения достаточно одного.', createFolder: 'Создать папку', record: 'запись', records: 'записей', measurements: 'измерений',
    settingsTitle: 'Ваши настройки', settingsLead: 'Пара параметров, чтобы дневник был удобнее.', profile: 'Личные данные', profileCopy: 'Используются только для выбора формулы оценки жира. Настройку можно изменить в любой момент.', gender: 'Пол', unspecified: 'Не указан', male: 'Мужской', female: 'Женский', language: 'Язык', languageCopy: 'Весь текст приложения будет отображаться на выбранном языке.', backup: 'Ваши данные — под вашим контролем', backupCopy: 'Всё хранится локально в этом браузере. Скачайте резервную копию или восстановите ранее сохранённую.', download: 'Скачать JSON-копию', restore: 'Восстановить из копии', backupTip: 'Восстановление заменит текущие папки и настройки. Перед изменениями появится подтверждение.', dataLocal: 'Только на этом устройстве', saved: 'Сохранено на устройстве', invalidBackup: 'Файл не является действительной копией Fitness Recorder. Данные не изменены.', restoreConfirm: 'Заменить все текущие записи и настройки данными из копии?', backupRestored: 'Копия успешно восстановлена.', backupDownloaded: 'Резервная копия скачана.', backupFormat: 'Резервная копия Fitness Recorder · версия 1',
    newFolder: 'Новая папка измерений', editFolder: 'Изменить измерения', folderCopy: 'Дата папки будет установлена автоматически при создании.', editCopy: 'Измените измерения, сохранённые в этой папке.', saveFolder: 'Сохранить папку', saveChanges: 'Сохранить изменения', cancel: 'Отмена', atLeastOne: 'Добавьте хотя бы одно измерение.', invalidNumber: 'Введите положительное число, не более двух знаков после запятой.', delete: 'Удалить папку', deleteTitle: 'Удалить эту папку?', deleteCopy: 'Папка и измерения будут удалены с устройства без возможности восстановления.', keepFolder: 'Оставить папку', confirmDelete: 'Удалить', folder: 'Папка', edit: 'Изменить', back: 'К дневнику', recorded: 'ДАТА ЗАПИСИ', measurementList: 'Измерения', estimates: 'Оценка состава тела', estimateNote: 'Это приблизительные оценки, а не медицинская рекомендация. Формулы окружностей могут отличаться от прямых измерений.',
    weight: 'Вес', height: 'Рост', neck: 'Шея', waist: 'Талия', hip: 'Бёдра', chest: 'Грудь', shoulder: 'Плечи', kg: 'кг', cm: 'см', fat: 'Оценка жира %', normalized: 'Нормализованный FFMI', pss: 'PSS', scoreOnly: 'Оценка', notAvailable: 'Пока недоступно', navyEstimate: 'Оценка по формуле ВМС США', needInputs: 'Чтобы рассчитать оценку, добавьте', needGender: 'выберите пол в настройках', needWeight: 'вес', needHeight: 'рост', needNeck: 'обхват шеи', needWaist: 'обхват талии', needHip: 'обхват бёдер', and: 'и', level: 'УРОВЕНЬ', noLevel: 'Оценка записана · ниже 31 уровень не присваивается', beginner: 'Начинающий', basic: 'Базовый атлет', intermediate: 'Атлет среднего уровня', advanced: 'Продвинутый атлет', professional: 'Профессиональный атлет', peak: 'Natural PEAK', femaleEquation: 'женские измерения окружности', bodyfatUnavailable: 'Для оценки Navy выберите в настройках мужской или женский пол.', openFolder: 'Открыть папку измерений', deleteError: 'Не удалось прочитать файл.',
  },
  tr: {
    brand: 'Fitness Recorder', subbrand: 'KİŞİSEL FİTNESS GÜNLÜĞÜ', navJournal: 'Günlüğüm', navSettings: 'Ayarlar', private: 'Kayıtlarınız bu cihazda kalır.', breadcrumbJournal: 'GÜNLÜĞÜNÜZ', breadcrumbSettings: 'TERCİHLER', breadcrumbDetail: 'ÖLÇÜM KLASÖRÜ',
    today: 'Kendini biraz daha tanı.', greeting: 'Bedenin, zaman içinde.', dashboardIntro: 'Kendi ritminizde değişimleri fark etmek ve hazır olduğunuzda geri dönmek için özel bir alan.', latestLevel: 'SON KAYIT · SEVİYE', noScore: 'Tahmin için gerekli ölçümler eklendiğinde seviyeniz görünür.', latestPss: 'SON PSS', score: 'PSS', folders: 'Ölçüm klasörleri', newestFirst: 'EN YENİDEN', newRecord: 'Yeni klasör', noRecordsTitle: 'Güzel bir başlangıç.', noRecords: 'İlk tarihli klasörünüzü oluşturun ve bugünkü ölçümlerinizden istediklerinizi ekleyin. Kaydetmek için bir ölçüm yeterli.', createFolder: 'Klasör oluştur', record: 'kayıt', records: 'kayıt', measurements: 'ölçüm',
    settingsTitle: 'Tercihleriniz', settingsLead: 'Günlüğünüzü kişiselleştiren birkaç seçim.', profile: 'Kişisel bilgiler', profileCopy: 'Yalnızca uygun vücut yağı tahmin denklemini seçmek için kullanılır. İstediğiniz zaman değiştirebilirsiniz.', gender: 'Cinsiyet', unspecified: 'Belirtilmedi', male: 'Erkek', female: 'Kadın', language: 'Dil', languageCopy: 'Uygulamadaki tüm metin seçtiğiniz dili kullanır.', backup: 'Verileriniz sizin kontrolünüzde', backupCopy: 'Her şey bu tarayıcıda yerel olarak saklanır. Yedek indirin veya önceden kaydettiğiniz yedeği geri yükleyin.', download: 'JSON yedeğini indir', restore: 'Yedekten geri yükle', backupTip: 'Geri yükleme mevcut klasörleri ve tercihleri değiştirir. Değişiklikten önce onayınız istenir.', dataLocal: 'Yalnızca bu cihazda saklanır', saved: 'Bu cihaza kaydedildi', invalidBackup: 'Bu geçerli bir Fitness Recorder yedeği değil. Hiçbir şey değiştirilmedi.', restoreConfirm: 'Tüm kayıtlar ve tercihler yedekteki verilerle değiştirilsin mi?', backupRestored: 'Yedek başarıyla geri yüklendi.', backupDownloaded: 'Yedek indirildi.', backupFormat: 'Fitness Recorder yedeği · sürüm 1',
    newFolder: 'Yeni ölçüm klasörü', editFolder: 'Ölçümleri düzenle', folderCopy: 'Klasörün tarihi oluşturulduğu güne göre otomatik belirlenir.', editCopy: 'Bu klasördeki ölçümleri güncelleyin.', saveFolder: 'Klasörü kaydet', saveChanges: 'Değişiklikleri kaydet', cancel: 'Vazgeç', atLeastOne: 'Kaydetmek için en az bir ölçüm ekleyin.', invalidNumber: 'En fazla iki ondalık basamaklı pozitif bir sayı girin.', delete: 'Klasörü sil', deleteTitle: 'Bu klasör silinsin mi?', deleteCopy: 'Klasör ve ölçümleri bu cihazdan kalıcı olarak silinecek.', keepFolder: 'Klasörü tut', confirmDelete: 'Kalıcı olarak sil', folder: 'Klasör', edit: 'Düzenle', back: 'Günlüğe dön', recorded: 'KAYIT TARİHİ', measurementList: 'Ölçümler', estimates: 'Vücut kompozisyonu tahminleri', estimateNote: 'Bunlar tahmindir, tıbbi tavsiye değildir. Çevre denklemleri doğrudan ölçümlerden farklı olabilir.',
    weight: 'Ağırlık', height: 'Boy', neck: 'Boyun', waist: 'Bel', hip: 'Kalça', chest: 'Göğüs', shoulder: 'Omuz', kg: 'kg', cm: 'cm', fat: 'Tahmini yağ %', normalized: 'Normalize FFMI', pss: 'PSS', scoreOnly: 'Puan', notAvailable: 'Henüz mevcut değil', navyEstimate: 'ABD Donanması tahmini', needInputs: 'Bu puanı tahmin etmek için ekleyin:', needGender: 'ayarlardan bir cinsiyet seçin', needWeight: 'ağırlık', needHeight: 'boy', needNeck: 'boyun', needWaist: 'bel', needHip: 'kalça çevresi', and: 've', level: 'SEVİYE', noLevel: 'Puan kaydedildi · 31 altında seviye yok', beginner: 'Başlangıç', basic: 'Temel atlet', intermediate: 'Orta seviye atlet', advanced: 'İleri seviye atlet', professional: 'Profesyonel atlet', peak: 'Natural PEAK', femaleEquation: 'kadın çevre ölçümleri', bodyfatUnavailable: 'Navy tahmini için ayarlardan erkek veya kadın seçin.', openFolder: 'Ölçüm klasörünü aç', deleteError: 'Dosya okunamadı.',
  },
  es: {
    brand: 'Fitness Recorder', subbrand: 'DIARIO PERSONAL DE FITNESS', navJournal: 'Mi diario', navSettings: 'Ajustes', private: 'Tus registros permanecen en este dispositivo.', breadcrumbJournal: 'TU DIARIO', breadcrumbSettings: 'PREFERENCIAS', breadcrumbDetail: 'CARPETA DE MEDIDAS',
    today: 'Conócete un poco mejor.', greeting: 'Tu cuerpo, con el tiempo.', dashboardIntro: 'Un espacio privado para observar patrones, seguir tu ritmo y volver cuando quieras.', latestLevel: 'ÚLTIMO REGISTRO · NIVEL', noScore: 'Tu nivel aparecerá cuando un registro incluya los datos necesarios para estimarlo.', latestPss: 'ÚLTIMO PSS', score: 'PSS', folders: 'Carpetas de medidas', newestFirst: 'MÁS RECIENTES', newRecord: 'Nueva carpeta', noRecordsTitle: 'Un buen lugar para empezar.', noRecords: 'Crea tu primera carpeta con fecha y añade las medidas que tengas hoy. Basta con una para guardar.', createFolder: 'Crear carpeta', record: 'registro', records: 'registros', measurements: 'medidas',
    settingsTitle: 'Tus preferencias', settingsLead: 'Un par de opciones para hacer tuyo este diario.', profile: 'Datos personales', profileCopy: 'Solo se usan para elegir la ecuación adecuada de estimación de grasa corporal. Puedes cambiarlos cuando quieras.', gender: 'Género', unspecified: 'Sin especificar', male: 'Masculino', female: 'Femenino', language: 'Idioma', languageCopy: 'Todo el texto de la aplicación usará el idioma seleccionado.', backup: 'Tus datos, en tus manos', backupCopy: 'Todo se guarda localmente en este navegador. Exporta una copia o restaura una que hayas guardado.', download: 'Descargar copia JSON', restore: 'Restaurar copia', backupTip: 'Al restaurar se reemplazarán las carpetas y preferencias actuales. Pediremos confirmación antes.', dataLocal: 'Guardado solo en este dispositivo', saved: 'Guardado en este dispositivo', invalidBackup: 'El archivo no es una copia válida de Fitness Recorder. No se ha cambiado nada.', restoreConfirm: '¿Quieres reemplazar todos los registros y preferencias con la copia?', backupRestored: 'Copia restaurada correctamente.', backupDownloaded: 'Copia descargada.', backupFormat: 'Copia de Fitness Recorder · versión 1',
    newFolder: 'Nueva carpeta de medidas', editFolder: 'Editar medidas', folderCopy: 'La fecha de la carpeta se asigna automáticamente al crearla.', editCopy: 'Actualiza las medidas guardadas en esta carpeta.', saveFolder: 'Guardar carpeta', saveChanges: 'Guardar cambios', cancel: 'Cancelar', atLeastOne: 'Añade al menos una medida para guardar esta carpeta.', invalidNumber: 'Usa un número positivo con hasta dos decimales.', delete: 'Eliminar carpeta', deleteTitle: '¿Eliminar esta carpeta?', deleteCopy: 'La carpeta y sus medidas se eliminarán permanentemente de este dispositivo.', keepFolder: 'Conservar carpeta', confirmDelete: 'Eliminar definitivamente', folder: 'Carpeta', edit: 'Editar', back: 'Volver al diario', recorded: 'FECHA DEL REGISTRO', measurementList: 'Medidas', estimates: 'Estimaciones de composición corporal', estimateNote: 'Son estimaciones, no consejos médicos. Las ecuaciones de perímetros pueden diferir de una medición directa.',
    weight: 'Peso', height: 'Altura', neck: 'Cuello', waist: 'Cintura', hip: 'Cadera', chest: 'Pecho', shoulder: 'Hombros', kg: 'kg', cm: 'cm', fat: 'Grasa estimada %', normalized: 'FFMI normalizado', pss: 'PSS', scoreOnly: 'Puntuación', notAvailable: 'Aún no disponible', navyEstimate: 'Estimación de la Marina de EE. UU.', needInputs: 'Para estimar esta puntuación, añade', needGender: 'elige un género en ajustes', needWeight: 'peso', needHeight: 'altura', needNeck: 'cuello', needWaist: 'cintura', needHip: 'perímetro de cadera', and: 'y', level: 'NIVEL', noLevel: 'Puntuación registrada · sin nivel por debajo de 31', beginner: 'Principiante', basic: 'Atleta básico', intermediate: 'Atleta intermedio', advanced: 'Atleta avanzado', professional: 'Atleta profesional', peak: 'Natural PEAK', femaleEquation: 'medidas de perímetro femenino', bodyfatUnavailable: 'Selecciona masculino o femenino en ajustes para usar la estimación Navy.', openFolder: 'Abrir carpeta de medidas', deleteError: 'No se pudo leer este archivo.',
  },
  fr: {
    brand: 'Fitness Recorder', subbrand: 'JOURNAL DE FITNESS PERSONNEL', navJournal: 'Mon journal', navSettings: 'Réglages', private: 'Vos données restent sur cet appareil.', breadcrumbJournal: 'VOTRE JOURNAL', breadcrumbSettings: 'PRÉFÉRENCES', breadcrumbDetail: 'DOSSIER DE MESURES',
    today: 'Mieux vous connaître.', greeting: 'Votre corps, au fil du temps.', dashboardIntro: 'Un espace personnel pour observer les évolutions, avancer à votre rythme et revenir quand vous le souhaitez.', latestLevel: 'DERNIER RELEVÉ · NIVEAU', noScore: 'Votre niveau apparaîtra dès qu’un relevé contiendra les données nécessaires à une estimation.', latestPss: 'DERNIER PSS', score: 'PSS', folders: 'Dossiers de mesures', newestFirst: 'PLUS RÉCENTS', newRecord: 'Nouveau dossier', noRecordsTitle: 'Un bon point de départ.', noRecords: 'Créez votre premier dossier daté et ajoutez les mesures dont vous disposez. Une seule suffit pour enregistrer.', createFolder: 'Créer un dossier', record: 'relevé', records: 'relevés', measurements: 'mesures',
    settingsTitle: 'Vos préférences', settingsLead: 'Quelques choix pour personnaliser votre journal.', profile: 'Informations personnelles', profileCopy: 'Utilisées uniquement pour choisir l’équation adaptée d’estimation de la masse grasse. Modifiables à tout moment.', gender: 'Genre', unspecified: 'Non précisé', male: 'Homme', female: 'Femme', language: 'Langue', languageCopy: 'Tous les textes de l’application utiliseront la langue choisie.', backup: 'Vos données, votre choix', backupCopy: 'Tout est stocké localement dans ce navigateur. Exportez une sauvegarde ou restaurez-en une déjà enregistrée.', download: 'Télécharger la sauvegarde JSON', restore: 'Restaurer une sauvegarde', backupTip: 'La restauration remplacera les dossiers et préférences actuels. Une confirmation sera demandée.', dataLocal: 'Stocké uniquement sur cet appareil', saved: 'Enregistré sur cet appareil', invalidBackup: 'Ce fichier n’est pas une sauvegarde Fitness Recorder valide. Aucune donnée n’a été modifiée.', restoreConfirm: 'Remplacer tous les relevés et préférences actuels par ceux de la sauvegarde ?', backupRestored: 'Sauvegarde restaurée.', backupDownloaded: 'Sauvegarde téléchargée.', backupFormat: 'Sauvegarde Fitness Recorder · version 1',
    newFolder: 'Nouveau dossier de mesures', editFolder: 'Modifier les mesures', folderCopy: 'La date du dossier est automatiquement définie lors de sa création.', editCopy: 'Modifiez les mesures enregistrées dans ce dossier.', saveFolder: 'Enregistrer le dossier', saveChanges: 'Enregistrer les modifications', cancel: 'Annuler', atLeastOne: 'Ajoutez au moins une mesure pour enregistrer ce dossier.', invalidNumber: 'Saisissez un nombre positif avec deux décimales maximum.', delete: 'Supprimer le dossier', deleteTitle: 'Supprimer ce dossier ?', deleteCopy: 'Ce dossier et ses mesures seront définitivement supprimés de cet appareil.', keepFolder: 'Conserver le dossier', confirmDelete: 'Supprimer définitivement', folder: 'Dossier', edit: 'Modifier', back: 'Retour au journal', recorded: 'DATE DU RELEVÉ', measurementList: 'Mesures', estimates: 'Estimations de composition corporelle', estimateNote: 'Ces calculs sont des estimations, pas un avis médical. Les équations de circonférence peuvent différer d’une mesure directe.',
    weight: 'Poids', height: 'Taille', neck: 'Cou', waist: 'Tour de taille', hip: 'Hanches', chest: 'Poitrine', shoulder: 'Épaules', kg: 'kg', cm: 'cm', fat: 'Masse grasse estimée %', normalized: 'FFMI normalisé', pss: 'PSS', scoreOnly: 'Score', notAvailable: 'Pas encore disponible', navyEstimate: 'Estimation de l’US Navy', needInputs: 'Pour estimer ce score, ajoutez', needGender: 'choisissez un genre dans les réglages', needWeight: 'poids', needHeight: 'taille', needNeck: 'tour de cou', needWaist: 'tour de taille', needHip: 'tour de hanches', and: 'et', level: 'NIVEAU', noLevel: 'Score enregistré · aucun niveau sous 31', beginner: 'Débutant', basic: 'Athlète débutant', intermediate: 'Athlète intermédiaire', advanced: 'Athlète avancé', professional: 'Athlète professionnel', peak: 'Natural PEAK', femaleEquation: 'mesures de circonférence féminines', bodyfatUnavailable: 'Choisissez homme ou femme dans les réglages pour utiliser l’estimation Navy.', openFolder: 'Ouvrir le dossier de mesures', deleteError: 'Impossible de lire ce fichier.',
  },
};

const languages: { id: Language; name: string; locale: string }[] = [
  { id: 'en', name: 'English', locale: 'en-US' }, { id: 'ru', name: 'Русский', locale: 'ru-RU' }, { id: 'tr', name: 'Türkçe', locale: 'tr-TR' }, { id: 'es', name: 'Español', locale: 'es-ES' }, { id: 'fr', name: 'Français', locale: 'fr-FR' },
];
const scoreWords: Record<Language, Record<string, string>> = {
  en: { newbie: 'Newbie', possibleSteroid: 'Possible Steroid Use', levelProgress: 'Progress in this level', highScoreNote: 'A high score alone is not proof of steroid use.' },
  ru: { newbie: 'Новичок', possibleSteroid: 'Возможное употребление стероидов', levelProgress: 'Прогресс на этом уровне', highScoreNote: 'Высокая оценка сама по себе не доказывает употребление стероидов.' },
  tr: { newbie: 'Acemi', possibleSteroid: 'Olası steroid kullanımı', levelProgress: 'Bu seviyedeki ilerleme', highScoreNote: 'Yüksek puan tek başına steroid kullanımını kanıtlamaz.' },
  es: { newbie: 'Novato', possibleSteroid: 'Posible uso de esteroides', levelProgress: 'Progreso en este nivel', highScoreNote: 'Una puntuación alta no demuestra por sí sola el uso de esteroides.' },
  fr: { newbie: 'Novice', possibleSteroid: 'Usage possible de stéroïdes', levelProgress: 'Progression dans ce niveau', highScoreNote: 'Un score élevé ne prouve pas à lui seul l’usage de stéroïdes.' },
};
const measurementWords: Record<Language, Record<string, string>> = {
  en: { arm: 'Arm', legs: 'Legs' },
  ru: { arm: 'Рука', legs: 'Ноги' },
  tr: { arm: 'Kol', legs: 'Bacaklar' },
  es: { arm: 'Brazo', legs: 'Piernas' },
  fr: { arm: 'Bras', legs: 'Jambes' },
};
const themeWords: Record<Language, Record<string, string>> = {
  en: { appearance: 'Appearance', appearanceCopy: 'Choose a light or dark look for your journal.', lightMode: 'Light', darkMode: 'Dark', switchToLight: 'Switch to light mode', switchToDark: 'Switch to dark mode' },
  ru: { appearance: 'Оформление', appearanceCopy: 'Выберите светлое или тёмное оформление дневника.', lightMode: 'Светлое', darkMode: 'Тёмное', switchToLight: 'Включить светлое оформление', switchToDark: 'Включить тёмное оформление' },
  tr: { appearance: 'Görünüm', appearanceCopy: 'Günlüğünüz için açık veya koyu görünümü seçin.', lightMode: 'Açık', darkMode: 'Koyu', switchToLight: 'Açık görünüme geç', switchToDark: 'Koyu görünüme geç' },
  es: { appearance: 'Apariencia', appearanceCopy: 'Elige un tema claro u oscuro para tu diario.', lightMode: 'Claro', darkMode: 'Oscuro', switchToLight: 'Cambiar al tema claro', switchToDark: 'Cambiar al tema oscuro' },
  fr: { appearance: 'Apparence', appearanceCopy: 'Choisissez un thème clair ou sombre pour votre journal.', lightMode: 'Clair', darkMode: 'Sombre', switchToLight: 'Passer au thème clair', switchToDark: 'Passer au thème sombre' },
};
const extraWords: Record<Language, Record<string, string>> = {
  en: { copyBackup: 'Copy backup text', backupCopied: 'Backup text copied. Paste it into a note or a message to yourself to keep it safe.', copyFailed: 'Copying was blocked. Use the backup file button instead.', pasteRestore: 'Restore from pasted text', pasteTitle: 'Paste your backup text', pastePlaceholder: 'Paste the copied backup text here…', pasteApply: 'Restore from text', pasteClose: 'Close', backupShared: 'Backup file ready. Choose where to save it (Drive, Files, a message to yourself…).', saveFailed: 'Could not create the backup file. Try “Copy backup text”.' },
  ru: { copyBackup: 'Скопировать текст резервной копии', backupCopied: 'Текст копии скопирован. Вставьте его в заметку или сообщение самому себе.', copyFailed: 'Копирование заблокировано. Используйте кнопку файла резервной копии.', pasteRestore: 'Восстановить из вставленного текста', pasteTitle: 'Вставьте текст резервной копии', pastePlaceholder: 'Вставьте сюда скопированный текст…', pasteApply: 'Восстановить из текста', pasteClose: 'Закрыть', backupShared: 'Файл копии готов. Выберите, куда сохранить (Диск, Файлы, сообщение себе…).', saveFailed: 'Не удалось создать файл копии. Попробуйте «Скопировать текст резервной копии».' },
  tr: { copyBackup: 'Yedek metnini kopyala', backupCopied: 'Yedek metni kopyalandı. Güvenli tutmak için bir nota veya kendinize bir mesaja yapıştırın.', copyFailed: 'Kopyalama engellendi. Bunun yerine yedek dosyası düğmesini kullanın.', pasteRestore: 'Yapıştırılan metinden geri yükle', pasteTitle: 'Yedek metninizi yapıştırın', pastePlaceholder: 'Kopyaladığınız yedek metnini buraya yapıştırın…', pasteApply: 'Metinden geri yükle', pasteClose: 'Kapat', backupShared: 'Yedek dosyası hazır. Nereye kaydedeceğinizi seçin (Drive, Dosyalar, kendinize mesaj…).', saveFailed: 'Yedek dosyası oluşturulamadı. “Yedek metnini kopyala” seçeneğini deneyin.' },
  es: { copyBackup: 'Copiar texto de la copia', backupCopied: 'Texto copiado. Pégalo en una nota o en un mensaje a ti mismo para guardarlo.', copyFailed: 'La copia fue bloqueada. Usa el botón del archivo de copia.', pasteRestore: 'Restaurar desde texto pegado', pasteTitle: 'Pega el texto de tu copia', pastePlaceholder: 'Pega aquí el texto copiado…', pasteApply: 'Restaurar desde texto', pasteClose: 'Cerrar', backupShared: 'Archivo de copia listo. Elige dónde guardarlo (Drive, Archivos, un mensaje a ti mismo…).', saveFailed: 'No se pudo crear el archivo. Prueba “Copiar texto de la copia”.' },
  fr: { copyBackup: 'Copier le texte de la sauvegarde', backupCopied: 'Texte copié. Collez-le dans une note ou un message à vous-même pour le garder.', copyFailed: 'La copie a été bloquée. Utilisez le bouton du fichier de sauvegarde.', pasteRestore: 'Restaurer depuis le texte collé', pasteTitle: 'Collez le texte de votre sauvegarde', pastePlaceholder: 'Collez ici le texte copié…', pasteApply: 'Restaurer depuis le texte', pasteClose: 'Fermer', backupShared: 'Fichier de sauvegarde prêt. Choisissez où l’enregistrer (Drive, Fichiers, un message à vous-même…).', saveFailed: 'Impossible de créer le fichier. Essayez « Copier le texte de la sauvegarde ».' },
};
const trendWords: Record<Language, Record<string, string>> = {
  en: { trendTitle: 'Progress over time', trendMetric: 'Measurement', trendNeedTwo: 'Add at least two records with this measurement to see a trend.', trendLatest: 'Latest', trendVsPrevious: 'vs previous record' },
  ru: { trendTitle: 'Прогресс во времени', trendMetric: 'Показатель', trendNeedTwo: 'Добавьте минимум две записи с этим показателем, чтобы увидеть график.', trendLatest: 'Последнее', trendVsPrevious: 'к предыдущей записи' },
  tr: { trendTitle: 'Zaman içindeki ilerleme', trendMetric: 'Ölçü', trendNeedTwo: 'Grafik için bu ölçüyü içeren en az iki kayıt ekleyin.', trendLatest: 'Son', trendVsPrevious: 'önceki kayda göre' },
  es: { trendTitle: 'Progreso en el tiempo', trendMetric: 'Medida', trendNeedTwo: 'Añade al menos dos registros con esta medida para ver la tendencia.', trendLatest: 'Último', trendVsPrevious: 'respecto al registro anterior' },
  fr: { trendTitle: 'Progression dans le temps', trendMetric: 'Mesure', trendNeedTwo: 'Ajoutez au moins deux enregistrements avec cette mesure pour voir la tendance.', trendLatest: 'Dernier', trendVsPrevious: 'par rapport au précédent' },
};
const lbWords: Record<Language, Record<string, string>> = {
 "en": {
  "navLeaderboards": "Leaderboards",
  "breadcrumbLb": "LEADERBOARDS",
  "lbTitle": "Leaderboards",
  "lbLead": "Ranked by PSS. Only your PSS, FFMI and body fat % are shared — never your measurements.",
  "lbFriends": "Friends",
  "lbFof": "Friends & their friends",
  "lbEmpty": "No one here yet. Set a nickname and add a friend.",
  "lbNeedNick": "Set a nickname below to appear on the leaderboards.",
  "lbNickLabel": "Nickname",
  "lbSave": "Save",
  "lbPhoto": "Profile photo",
  "lbPhotoHint": "Max 5 MB. JPG, PNG or WebP.",
  "lbAddFriend": "Add friend",
  "lbCodeIs": "Your friend code",
  "lbCodeExpires": "Valid for 24 hours.",
  "lbCopy": "Copy",
  "lbCopied": "Copied. Send it to your friend.",
  "lbShareText": "Add me on Fitness Recorder with this code:",
  "lbEnterCode": "Enter a friend code",
  "lbAdd": "Add",
  "lbFriendAdded": "You are now friends with",
  "lbNickTaken": "That nickname is taken.",
  "lbCodeInvalid": "Invalid or expired code.",
  "lbOwnCode": "This is your own code.",
  "lbNetwork": "No connection. Try again online.",
  "lbError": "Something went wrong.",
  "lbTooBig": "Photo is larger than 5 MB.",
  "lbBadImage": "Could not read this image.",
  "lbSaved": "Saved.",
  "lbFat": "Fat %",
  "lbYou": "you",
  "agoNow": "just now",
  "agoM": "{n}m ago",
  "agoH": "{n}h ago",
  "agoD": "{n}d ago",
  "lbNoStats": "—",
  "acctTitle": "Account backup",
  "acctLead": "Link your email so your nickname, friends and photo survive reinstalling the app.",
  "acctEmail": "Email",
  "acctPassword": "Password (min. 6)",
  "acctLinkBtn": "Link email",
  "acctCheckMail": "Check your email and confirm the link, then come back here and set a password.",
  "acctLinked": "Linked email",
  "acctPendingNote": "Waiting for confirmation:",
  "acctSetPw": "Set password",
  "acctSignInTitle": "Already have an account? Sign in",
  "acctSignIn": "Sign in",
  "acctBadCreds": "Wrong email or password.",
  "acctEmailUsed": "This email is already in use. Sign in instead.",
  "acctShort": "Password must be at least 6 characters.",
  "acctRate": "Too many attempts. Try again later.",
  "acctCaptcha": "Verification failed. Try again.",
  "acctChangePw": "Change password",
  "lbRemoveFriend": "Remove friend",
  "lbRemoveConfirm": "Remove {name} from your friends?",
  "lbRemoved": "Friend removed.",
  "lbCodeDeleted": "Code deleted.",
  "lbDeleteCode": "Delete code",
  "acctVerifyNeeded": "You need to verify your email. Open the link we sent to {email}.",
  "acctVerified": "Email verified.",
  "acctPwSaved": "Password saved and confirmed."
 },
 "tr": {
  "navLeaderboards": "Sıralama",
  "breadcrumbLb": "SIRALAMA",
  "lbTitle": "Leaderboards",
  "lbLead": "PSS’e göre sıralanır. Yalnızca PSS, FFMI ve yağ oranın paylaşılır; ölçülerin asla.",
  "lbFriends": "Arkadaşlar",
  "lbFof": "Arkadaşlarım ve arkadaşları",
  "lbEmpty": "Henüz kimse yok. Bir nickname belirle ve arkadaş ekle.",
  "lbNeedNick": "Leaderboards’da görünmek için aşağıdan nickname belirle.",
  "lbNickLabel": "Nickname",
  "lbSave": "Kaydet",
  "lbPhoto": "Profil fotoğrafı",
  "lbPhotoHint": "En fazla 5 MB. JPG, PNG veya WebP.",
  "lbAddFriend": "Arkadaş ekle",
  "lbCodeIs": "Arkadaş kodun",
  "lbCodeExpires": "24 saat geçerli.",
  "lbCopy": "Kopyala",
  "lbCopied": "Kopyalandı. Arkadaşına gönder.",
  "lbShareText": "Fitness Recorder’da beni bu kodla ekle:",
  "lbEnterCode": "Arkadaş kodunu gir",
  "lbAdd": "Ekle",
  "lbFriendAdded": "Artık arkadaşsınız:",
  "lbNickTaken": "Bu nickname alınmış.",
  "lbCodeInvalid": "Kod geçersiz veya süresi dolmuş.",
  "lbOwnCode": "Bu senin kendi kodun.",
  "lbNetwork": "Bağlantı yok. İnternetle tekrar dene.",
  "lbError": "Bir şeyler ters gitti.",
  "lbTooBig": "Fotoğraf 5 MB’tan büyük.",
  "lbBadImage": "Bu görsel okunamadı.",
  "lbSaved": "Kaydedildi.",
  "lbFat": "Yağ %",
  "lbYou": "sen",
  "agoNow": "şimdi",
  "agoM": "{n}dk önce",
  "agoH": "{n}sa önce",
  "agoD": "{n}g önce",
  "lbNoStats": "—",
  "acctTitle": "Hesap yedeği",
  "acctLead": "E-postanı bağla; uygulamayı silip kursan bile nickname, arkadaşlar ve fotoğrafın kaybolmasın.",
  "acctEmail": "E-posta",
  "acctPassword": "Şifre (en az 6)",
  "acctLinkBtn": "E-postayı bağla",
  "acctCheckMail": "E-postanı kontrol edip bağlantıyı onayla, sonra buraya dönüp şifre belirle.",
  "acctLinked": "Bağlı e-posta",
  "acctPendingNote": "Onay bekleniyor:",
  "acctSetPw": "Şifre belirle",
  "acctSignInTitle": "Zaten hesabın var mı? Giriş yap",
  "acctSignIn": "Giriş yap",
  "acctBadCreds": "E-posta veya şifre hatalı.",
  "acctEmailUsed": "Bu e-posta zaten kullanımda. Giriş yapmayı dene.",
  "acctShort": "Şifre en az 6 karakter olmalı.",
  "acctRate": "Çok fazla deneme. Daha sonra tekrar dene.",
  "acctCaptcha": "Doğrulama başarısız. Tekrar dene.",
  "acctChangePw": "Şifreyi değiştir",
  "lbRemoveFriend": "Arkadaşlıktan çıkar",
  "lbRemoveConfirm": "{name} arkadaşlarından çıkarılsın mı?",
  "lbRemoved": "Arkadaş çıkarıldı.",
  "lbCodeDeleted": "Kod silindi.",
  "lbDeleteCode": "Kodu sil",
  "acctVerifyNeeded": "E-postanı doğrulaman gerekiyor. {email} adresine gönderdiğimiz bağlantıyı aç.",
  "acctVerified": "E-posta doğrulandı.",
  "acctPwSaved": "Şifre kaydedildi ve onaylandı."
 },
 "ru": {
  "navLeaderboards": "Рейтинг",
  "breadcrumbLb": "РЕЙТИНГ",
  "lbTitle": "Рейтинг",
  "lbLead": "Сортировка по PSS. Передаются только PSS, FFMI и % жира, но не ваши измерения.",
  "lbFriends": "Друзья",
  "lbFof": "Друзья и их друзья",
  "lbEmpty": "Пока никого нет. Задайте никнейм и добавьте друга.",
  "lbNeedNick": "Задайте никнейм ниже, чтобы появиться в рейтинге.",
  "lbNickLabel": "Никнейм",
  "lbSave": "Сохранить",
  "lbPhoto": "Фото профиля",
  "lbPhotoHint": "До 5 МБ. JPG, PNG или WebP.",
  "lbAddFriend": "Добавить друга",
  "lbCodeIs": "Ваш код друга",
  "lbCodeExpires": "Действует 24 часа.",
  "lbCopy": "Копировать",
  "lbCopied": "Скопировано. Отправьте другу.",
  "lbShareText": "Добавьте меня в Fitness Recorder по этому коду:",
  "lbEnterCode": "Введите код друга",
  "lbAdd": "Добавить",
  "lbFriendAdded": "Теперь вы друзья:",
  "lbNickTaken": "Этот никнейм занят.",
  "lbCodeInvalid": "Код недействителен или истёк.",
  "lbOwnCode": "Это ваш собственный код.",
  "lbNetwork": "Нет соединения. Повторите онлайн.",
  "lbError": "Что-то пошло не так.",
  "lbTooBig": "Фото больше 5 МБ.",
  "lbBadImage": "Не удалось прочитать изображение.",
  "lbSaved": "Сохранено.",
  "lbFat": "Жир %",
  "lbYou": "вы",
  "agoNow": "только что",
  "agoM": "{n} мин назад",
  "agoH": "{n} ч назад",
  "agoD": "{n} д назад",
  "lbNoStats": "—",
  "acctTitle": "Резервный аккаунт",
  "acctLead": "Привяжите e-mail, чтобы никнейм, друзья и фото сохранились после переустановки.",
  "acctEmail": "E-mail",
  "acctPassword": "Пароль (мин. 6)",
  "acctLinkBtn": "Привязать e-mail",
  "acctCheckMail": "Подтвердите ссылку в письме, затем вернитесь сюда и задайте пароль.",
  "acctLinked": "Привязанный e-mail",
  "acctPendingNote": "Ожидает подтверждения:",
  "acctSetPw": "Задать пароль",
  "acctSignInTitle": "Уже есть аккаунт? Войти",
  "acctSignIn": "Войти",
  "acctBadCreds": "Неверный e-mail или пароль.",
  "acctEmailUsed": "Этот e-mail уже используется. Войдите.",
  "acctShort": "Пароль должен быть не короче 6 символов.",
  "acctRate": "Слишком много попыток. Повторите позже.",
  "acctCaptcha": "Проверка не пройдена. Повторите.",
  "acctChangePw": "Сменить пароль",
  "lbRemoveFriend": "Удалить из друзей",
  "lbRemoveConfirm": "Удалить {name} из друзей?",
  "lbRemoved": "Друг удалён.",
  "lbCodeDeleted": "Код удалён.",
  "lbDeleteCode": "Удалить код",
  "acctVerifyNeeded": "Нужно подтвердить e-mail. Откройте ссылку, отправленную на {email}.",
  "acctVerified": "E-mail подтверждён.",
  "acctPwSaved": "Пароль сохранён и подтверждён."
 },
 "es": {
  "navLeaderboards": "Clasificación",
  "breadcrumbLb": "CLASIFICACIÓN",
  "lbTitle": "Clasificación",
  "lbLead": "Ordenada por PSS. Solo se comparten tu PSS, FFMI y % de grasa, nunca tus medidas.",
  "lbFriends": "Amigos",
  "lbFof": "Amigos y sus amigos",
  "lbEmpty": "Aún no hay nadie. Elige un apodo y añade un amigo.",
  "lbNeedNick": "Elige un apodo abajo para aparecer en la clasificación.",
  "lbNickLabel": "Apodo",
  "lbSave": "Guardar",
  "lbPhoto": "Foto de perfil",
  "lbPhotoHint": "Máx. 5 MB. JPG, PNG o WebP.",
  "lbAddFriend": "Añadir amigo",
  "lbCodeIs": "Tu código de amigo",
  "lbCodeExpires": "Válido 24 horas.",
  "lbCopy": "Copiar",
  "lbCopied": "Copiado. Envíaselo a tu amigo.",
  "lbShareText": "Añádeme en Fitness Recorder con este código:",
  "lbEnterCode": "Introduce un código de amigo",
  "lbAdd": "Añadir",
  "lbFriendAdded": "Ahora sois amigos:",
  "lbNickTaken": "Ese apodo ya está en uso.",
  "lbCodeInvalid": "Código no válido o caducado.",
  "lbOwnCode": "Este es tu propio código.",
  "lbNetwork": "Sin conexión. Inténtalo de nuevo online.",
  "lbError": "Algo salió mal.",
  "lbTooBig": "La foto supera 5 MB.",
  "lbBadImage": "No se pudo leer la imagen.",
  "lbSaved": "Guardado.",
  "lbFat": "Grasa %",
  "lbYou": "tú",
  "agoNow": "ahora",
  "agoM": "hace {n} min",
  "agoH": "hace {n} h",
  "agoD": "hace {n} d",
  "lbNoStats": "—",
  "acctTitle": "Copia de cuenta",
  "acctLead": "Vincula tu correo para conservar apodo, amigos y foto al reinstalar la app.",
  "acctEmail": "Correo",
  "acctPassword": "Contraseña (mín. 6)",
  "acctLinkBtn": "Vincular correo",
  "acctCheckMail": "Confirma el enlace en tu correo y vuelve aquí para crear una contraseña.",
  "acctLinked": "Correo vinculado",
  "acctPendingNote": "Pendiente de confirmar:",
  "acctSetPw": "Crear contraseña",
  "acctSignInTitle": "¿Ya tienes cuenta? Inicia sesión",
  "acctSignIn": "Iniciar sesión",
  "acctBadCreds": "Correo o contraseña incorrectos.",
  "acctEmailUsed": "Este correo ya está en uso. Inicia sesión.",
  "acctShort": "La contraseña debe tener al menos 6 caracteres.",
  "acctRate": "Demasiados intentos. Inténtalo más tarde.",
  "acctCaptcha": "Verificación fallida. Inténtalo de nuevo.",
  "acctChangePw": "Cambiar contraseña",
  "lbRemoveFriend": "Quitar amigo",
  "lbRemoveConfirm": "¿Quitar a {name} de tus amigos?",
  "lbRemoved": "Amigo eliminado.",
  "lbCodeDeleted": "Código eliminado.",
  "lbDeleteCode": "Eliminar código",
  "acctVerifyNeeded": "Debes verificar tu correo. Abre el enlace enviado a {email}.",
  "acctVerified": "Correo verificado.",
  "acctPwSaved": "Contraseña guardada y confirmada."
 },
 "fr": {
  "navLeaderboards": "Classement",
  "breadcrumbLb": "CLASSEMENT",
  "lbTitle": "Classement",
  "lbLead": "Classé par PSS. Seuls votre PSS, FFMI et % de masse grasse sont partagés, jamais vos mesures.",
  "lbFriends": "Amis",
  "lbFof": "Amis et leurs amis",
  "lbEmpty": "Personne pour l’instant. Choisissez un pseudo et ajoutez un ami.",
  "lbNeedNick": "Choisissez un pseudo ci-dessous pour apparaître au classement.",
  "lbNickLabel": "Pseudo",
  "lbSave": "Enregistrer",
  "lbPhoto": "Photo de profil",
  "lbPhotoHint": "5 Mo max. JPG, PNG ou WebP.",
  "lbAddFriend": "Ajouter un ami",
  "lbCodeIs": "Votre code ami",
  "lbCodeExpires": "Valable 24 heures.",
  "lbCopy": "Copier",
  "lbCopied": "Copié. Envoyez-le à votre ami.",
  "lbShareText": "Ajoutez-moi sur Fitness Recorder avec ce code :",
  "lbEnterCode": "Saisissez un code ami",
  "lbAdd": "Ajouter",
  "lbFriendAdded": "Vous êtes maintenant amis :",
  "lbNickTaken": "Ce pseudo est déjà pris.",
  "lbCodeInvalid": "Code invalide ou expiré.",
  "lbOwnCode": "Ceci est votre propre code.",
  "lbNetwork": "Pas de connexion. Réessayez en ligne.",
  "lbError": "Une erreur est survenue.",
  "lbTooBig": "La photo dépasse 5 Mo.",
  "lbBadImage": "Impossible de lire l’image.",
  "lbSaved": "Enregistré.",
  "lbFat": "Gras %",
  "lbYou": "vous",
  "agoNow": "à l’instant",
  "agoM": "il y a {n} min",
  "agoH": "il y a {n} h",
  "agoD": "il y a {n} j",
  "lbNoStats": "—",
  "acctTitle": "Sauvegarde du compte",
  "acctLead": "Liez votre e-mail pour conserver pseudo, amis et photo après une réinstallation.",
  "acctEmail": "E-mail",
  "acctPassword": "Mot de passe (min. 6)",
  "acctLinkBtn": "Lier l’e-mail",
  "acctCheckMail": "Confirmez le lien reçu par e-mail, puis revenez ici définir un mot de passe.",
  "acctLinked": "E-mail lié",
  "acctPendingNote": "En attente de confirmation :",
  "acctSetPw": "Définir le mot de passe",
  "acctSignInTitle": "Déjà un compte ? Se connecter",
  "acctSignIn": "Se connecter",
  "acctBadCreds": "E-mail ou mot de passe incorrect.",
  "acctEmailUsed": "Cet e-mail est déjà utilisé. Connectez-vous.",
  "acctShort": "Le mot de passe doit contenir au moins 6 caractères.",
  "acctRate": "Trop de tentatives. Réessayez plus tard.",
  "acctCaptcha": "Vérification échouée. Réessayez.",
  "acctChangePw": "Changer le mot de passe",
  "lbRemoveFriend": "Retirer l’ami",
  "lbRemoveConfirm": "Retirer {name} de vos amis ?",
  "lbRemoved": "Ami retiré.",
  "lbCodeDeleted": "Code supprimé.",
  "lbDeleteCode": "Supprimer le code",
  "acctVerifyNeeded": "Vous devez vérifier votre e-mail. Ouvrez le lien envoyé à {email}.",
  "acctVerified": "E-mail vérifié.",
  "acctPwSaved": "Mot de passe enregistré et confirmé."
 }
};
const fatLowWords: Record<Language, string> = {
  en: 'PSS is not calculated because the estimated body fat is too low to be reliable.',
  ru: 'PSS не рассчитывается: оценка жира слишком низкая для надёжного результата.',
  tr: 'Tahmini yağ oranı güvenilir olmayacak kadar düşük olduğu için PSS hesaplanmadı.',
  es: 'No se calcula el PSS porque la grasa corporal estimada es demasiado baja para ser fiable.',
  fr: 'Le PSS n’est pas calculé : la masse grasse estimée est trop basse pour être fiable.',
};
const localeFor = (language: Language) => languages.find((item) => item.id === language)?.locale ?? 'en-US';
const tr = (language: Language, key: string) => key === 'fatTooLow' ? fatLowWords[language] : lbWords[language][key] ?? trendWords[language][key] ?? extraWords[language][key] ?? themeWords[language][key] ?? measurementWords[language][key] ?? scoreWords[language][key] ?? words[language][key] ?? words.en[key] ?? key;
const emptyMeasurements = (): Measurements => ({ weight: null, height: null, neck: null, waist: null, hip: null, chest: null, shoulder: null, arm: null, legs: null });
const parseNumber = (raw: string): number | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(trimmed)) return Number.NaN;
  const parsed = Number(trimmed.replace(',', '.'));
  return parsed > 0 ? parsed : Number.NaN;
};
const fmt = (value: number, language: Language, digits = 1) => new Intl.NumberFormat(localeFor(language), { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(value);
const estimateBodyFat = (item: RecordItem, gender: Gender): number | null => {
  const v = item.values;
  if (!v.height || !v.neck || !v.waist || gender === 'unspecified') return null;
  if (gender === 'male') {
    if (v.waist <= v.neck) return null;
    const inches = (centimeters: number) => centimeters / 2.54;
    const estimate = 86.010 * Math.log10(inches(v.waist - v.neck)) - 70.041 * Math.log10(inches(v.height)) + 36.76;
    return Number.isFinite(estimate) ? estimate : null;
  }
  if (!v.hip || v.waist + v.hip <= v.neck) return null;
  const denominator = 1.29579 - 0.35004 * Math.log10(v.waist + v.hip - v.neck) + 0.22100 * Math.log10(v.height);
  const estimate = 495 / denominator - 450;
  return Number.isFinite(estimate) ? estimate : null;
};
const estimateScores = (item: RecordItem, gender: Gender) => {
  const fat = estimateBodyFat(item, gender);
  const { weight, height } = item.values;
  if (fat === null || !weight || !height) return { fat, normalized: null as number | null, pss: null as number | null, fatTooLow: false };
  const heightM = height / 100;
  const ffmi = weight * (1 - fat / 100) / (heightM * heightM);
  const normalized = ffmi + (gender === 'female' ? 6.0 : 6.1) * (1.8 - heightM);
  const ffmiBaseline = gender === 'female' ? 11.0 : 15.4;
  const referenceBodyFat = gender === 'female' ? 22.0 : 15.0;
  const d = referenceBodyFat - fat;
  const correctedFat = d < 0
    ? 0.75 * d - 0.005 * d * d
    : 2.0 * d + 0.08 * d * d;
  if (fat < (gender === 'female' ? 7 : 2)) return { fat, normalized, pss: null as number | null, fatTooLow: true };
  const rawPss = 10 * (normalized - ffmiBaseline) + correctedFat;
  const pss = gender === 'female' ? Math.max(0, rawPss) : rawPss;
  return { fat, normalized, pss, fatTooLow: false };
};
type ScoreLevel = 'newbie' | 'beginner' | 'basic' | 'intermediate' | 'advanced' | 'professional' | 'peak' | 'possibleSteroid';
type ScoreBand = { min: number; max: number };
const scoreBands: Partial<Record<ScoreLevel, ScoreBand>> = {
  beginner: { min: 31, max: 42 },
  basic: { min: 42, max: 55 },
  intermediate: { min: 55, max: 70 },
  advanced: { min: 70, max: 78 },
  professional: { min: 78, max: 94 },
  peak: { min: 94, max: 110 },
};
const levelKey = (score: number): ScoreLevel => score < 31 ? 'newbie' :
    score > 110 ? 'possibleSteroid' :
    score < 42 ? 'beginner' :
    score < 55 ? 'basic' :
    score < 70 ? 'intermediate' :
    score < 78 ? 'advanced' :
    score < 94 ? 'professional' : 'peak';
const formatDate = (date: string, language: Language, options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' }) => new Intl.DateTimeFormat(localeFor(language), options).format(new Date(date));

function LevelProgress({ score, language, t, testId, className = '' }: { score: number; language: Language; t: (key: string) => string; testId: string; className?: string }) {
  const level = levelKey(score);
  const band = scoreBands[level];
  if (!band) return null;
  const progress = Math.max(0, Math.min(100, ((score - band.min) / (band.max - band.min)) * 100));
  return <div className={`level-progress ${className}`} data-testid={testId}>
    <div className="level-progress-meta"><span>{t('levelProgress')}</span><span>{fmt(band.min, language)} / {fmt(band.max, language)}</span></div>
    <div className="level-progress-track" role="progressbar" aria-label={`${t(level)} — ${t('levelProgress')}`} aria-valuemin={band.min} aria-valuemax={band.max} aria-valuenow={score} data-testid={`${testId}-bar`}>
      <span className="level-progress-fill" style={{ width: `${progress}%` }} />
    </div>
  </div>;
}

function readLocal<T>(key: string, fallback: T): T {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback; } catch { return fallback; }
}

function AppRoot() {
  const [location, setLocation] = useLocation();
  const [records, setRecords] = useState<RecordItem[]>(() => readLocal<RecordItem[]>(STORAGE_RECORDS, []).map((record) => ({ ...record, values: { ...emptyMeasurements(), ...record.values } })));
  const [settings, setSettings] = useState<Settings>(() => ({
    gender: 'unspecified',
    language: 'en',
    theme: 'light',
    ...readLocal<Partial<Settings>>(STORAGE_SETTINGS, {}),
  }));
  const [editor, setEditor] = useState<{ mode: 'new' | 'edit'; record?: RecordItem } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [toast, setToast] = useState('');
  const [formError, setFormError] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [restoreSuccess, setRestoreSuccess] = useState('');
  const importInput = useRef<HTMLInputElement>(null);
  const t = (key: string) => tr(settings.language, key);

  useEffect(() => { localStorage.setItem(STORAGE_RECORDS, JSON.stringify(records)); }, [records]);
  useEffect(() => {
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings]);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 2600); return () => window.clearTimeout(timer); }, [toast]);

  const sortedRecords = useMemo(() => [...records].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [records]);
  const latestRecord = sortedRecords[0];
  const latestStats = useMemo(() => latestRecord ? estimateScores(latestRecord, settings.gender) : null, [latestRecord, settings.gender]);
  useEffect(() => {
    if (latestStats && hasSession()) syncStats(latestStats.pss, latestStats.normalized, latestStats.fat).catch(() => {});
  }, [latestStats?.pss, latestStats?.normalized, latestStats?.fat]);
  const activeId = location.startsWith('/records/') ? decodeURIComponent(location.slice('/records/'.length)) : '';
  const activeRecord = records.find((item) => item.id === activeId);
  const isSettings = location === '/settings';
  const isLb = location === '/leaderboards';
  const isDetail = location.startsWith('/records/');
  const goHome = () => setLocation('/');
  const openNew = () => { setFormError(''); setEditor({ mode: 'new' }); };
  const openEdit = (record: RecordItem) => { setFormError(''); setEditor({ mode: 'edit', record }); };
  const saveRecord = (rawValues: Record<FieldKey, string>) => {
    const parsed = {} as Measurements;
    for (const field of fieldKeys) {
      const value = parseNumber(rawValues[field]);
      if (Number.isNaN(value)) { setFormError(t('invalidNumber')); return; }
      parsed[field] = value;
    }
    if (fieldKeys.every((field) => parsed[field] === null)) { setFormError(t('atLeastOne')); return; }
    if (editor?.mode === 'edit' && editor.record) {
      setRecords((current) => current.map((item) => item.id === editor.record?.id ? { ...item, values: parsed } : item));
    } else {
      const now = new Date();
      const item: RecordItem = { id: `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`, createdAt: now.toISOString(), values: parsed };
      setRecords((current) => [...current, item]);
      setLocation(`/records/${encodeURIComponent(item.id)}`);
    }
    setEditor(null); setToast(t('saved'));
  };
  const removeRecord = () => {
    if (!activeRecord) return;
    setRecords((current) => current.filter((item) => item.id !== activeRecord.id));
    setConfirmDelete(false); setLocation('/'); setToast(t('saved'));
  };
  const updateSettings = (patch: Partial<Settings>) => setSettings((current) => ({ ...current, ...patch }));
  const buildBackup = (): string => {
    const payload: Backup = { version: 1, exportedAt: new Date().toISOString(), records, settings };
    return JSON.stringify(payload, null, 2);
  };
  const exportBackup = async () => {
    setRestoreError(''); setRestoreSuccess('');
    try {
      const result = await saveBackupFile(`fitness-recorder-${new Date().toISOString().slice(0, 10)}.json`, buildBackup());
      setRestoreSuccess(t(result === 'shared' ? 'backupShared' : 'backupDownloaded'));
    } catch (error) {
      if (!isShareCancel(error)) setRestoreError(t('saveFailed'));
    }
  };
  const copyBackup = async () => {
    setRestoreError(''); setRestoreSuccess('');
    if (await copyText(buildBackup())) setRestoreSuccess(t('backupCopied')); else setRestoreError(t('copyFailed'));
  };
  const applyBackup = (raw: string): boolean => {
    setRestoreError(''); setRestoreSuccess('');
    try {
      const value = JSON.parse(raw.trim()) as Partial<Backup>;
      const validSettings = value.settings && ['male', 'female', 'unspecified'].includes(value.settings.gender) && ['en', 'ru', 'tr', 'es', 'fr'].includes(value.settings.language) && (value.settings.theme == null || ['light', 'dark'].includes(value.settings.theme));
      const validRecords = Array.isArray(value.records) && value.records.every((item) => item && typeof item.id === 'string' && typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt)) && item.values && fieldKeys.every((field) => item.values[field] == null || (typeof item.values[field] === 'number' && Number.isFinite(item.values[field]) && item.values[field] > 0)));
      if (value.version !== 1 || !validSettings || !validRecords) throw new Error('invalid');
      if (!window.confirm(t('restoreConfirm'))) return false;
      const restoredRecords = (value.records as RecordItem[]).map((record) => ({ ...record, values: { ...emptyMeasurements(), ...record.values } }));
      const importedSettings = value.settings as Settings;
      const restoredSettings = { ...importedSettings, theme: importedSettings.theme ?? 'light' };
      setRecords(restoredRecords); setSettings(restoredSettings);
      setRestoreSuccess(tr(importedSettings.language, 'backupRestored'));
      return true;
    } catch { setRestoreError(t('invalidBackup')); return false; }
  };
  const importBackup = async (file?: File) => {
    if (!file) return;
    try { applyBackup(await file.text()); } catch { setRestoreError(t('invalidBackup')); }
    if (importInput.current) importInput.current.value = '';
  };

  return (
    <div className="app-shell">
      <aside className="side-rail">
        <div className="brand">
          <img className="brand-mark" src={`${import.meta.env.BASE_URL}app-icon.png`} alt="" width={36} height={36} />
          <div><div className="brand-name">{t('brand')}</div><span className="brand-sub">{t('subbrand')}</span></div>
        </div>
        <div className="nav-label">{t('today')}</div>
        <nav className="nav-links" aria-label={t('today')}>
          <button type="button" className={`nav-link ${!isSettings && !isLb ? 'active' : ''}`} data-testid="nav-journal" onClick={goHome}><Ruler size={17} />{t('navJournal')}</button>
          <button type="button" className={`nav-link ${isLb ? 'active' : ''}`} data-testid="nav-leaderboards" onClick={() => setLocation('/leaderboards')}><Trophy size={17} />{t('navLeaderboards')}</button>
          <button type="button" className={`nav-link ${isSettings ? 'active' : ''}`} data-testid="nav-settings" onClick={() => setLocation('/settings')}><SettingsIcon size={17} />{t('navSettings')}</button>
        </nav>
        <div className="rail-note"><ShieldCheck size={17} style={{ marginBottom: 9 }} /><br />{t('private')}</div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">{isLb ? t('breadcrumbLb') : isSettings ? t('breadcrumbSettings') : isDetail ? t('breadcrumbDetail') : t('breadcrumbJournal')}</div>
          <div className="topbar-actions">
            <div className="top-meta"><span className="status-dot" />{t('dataLocal')}</div>
            <button type="button" className="theme-toggle-button" onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })} aria-label={t(settings.theme === 'dark' ? 'switchToLight' : 'switchToDark')} data-testid="button-toggle-theme">
              {settings.theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              <span>{t(settings.theme === 'dark' ? 'lightMode' : 'darkMode')}</span>
            </button>
          </div>
        </header>
        {isLb ? <LeaderboardsPage t={t} language={settings.language} stats={latestStats} /> : isSettings ? <SettingsPage t={t} settings={settings} updateSettings={updateSettings} exportBackup={exportBackup} copyBackup={copyBackup} restoreText={applyBackup} onImport={importBackup} importInput={importInput} restoreError={restoreError} restoreSuccess={restoreSuccess} /> :
          isDetail && activeRecord ? <DetailPage record={activeRecord} settings={settings} t={t} openEdit={() => openEdit(activeRecord)} onDelete={() => setConfirmDelete(true)} goHome={goHome} /> :
            isDetail ? <NotFound t={t} goHome={goHome} /> :
              <Dashboard records={sortedRecords} latestRecord={latestRecord} settings={settings} t={t} openNew={openNew} onOpen={(id) => setLocation(`/records/${encodeURIComponent(id)}`)} />}
      </main>
      {editor && <RecordEditor editor={editor} t={t} onClose={() => setEditor(null)} onSave={saveRecord} error={formError} />}
      {confirmDelete && activeRecord && <ConfirmDialog t={t} onCancel={() => setConfirmDelete(false)} onConfirm={removeRecord} />}
      {toast && <div className="toast-message" role="status" data-testid="status-toast">{toast}</div>}
    </div>
  );
}

type TrendKey = FieldKey | 'pss' | 'fat' | 'normalized';
const trendKeys: TrendKey[] = ['weight', 'waist', 'pss', 'fat', 'normalized', 'chest', 'shoulder', 'arm', 'legs', 'neck', 'hip', 'height'];
const trendValue = (record: RecordItem, key: TrendKey, gender: Gender): number | null => {
  if (key === 'pss' || key === 'fat' || key === 'normalized') {
    const estimate = estimateScores(record, gender);
    return key === 'pss' ? estimate.pss : key === 'fat' ? estimate.fat : estimate.normalized;
  }
  return record.values[key];
};

function TrendChart({ records, settings, t }: { records: RecordItem[]; settings: Settings; t: (key: string) => string }) {
  const [metric, setMetricState] = useState<TrendKey>(() => {
    const saved = readLocal<string>(STORAGE_TREND, 'weight');
    return (trendKeys as string[]).includes(saved) ? saved as TrendKey : 'weight';
  });
  const setMetric = (key: TrendKey) => { setMetricState(key); try { localStorage.setItem(STORAGE_TREND, JSON.stringify(key)); } catch { /* ignore */ } };
  const language = settings.language;
  const points = useMemo(() => records
    .map((record) => ({ time: Date.parse(record.createdAt), value: trendValue(record, metric, settings.gender) }))
    .filter((point): point is { time: number; value: number } => point.value !== null && Number.isFinite(point.value) && Number.isFinite(point.time))
    .sort((a, b) => a.time - b.time), [records, metric, settings.gender]);
  const unit = metric === 'weight' ? t('kg') : metric === 'fat' ? '%' : metric === 'pss' || metric === 'normalized' ? '' : t('cm');
  const width = 600, height = 220, padLeft = 46, padRight = 18, padTop = 16, padBottom = 30;
  let chart;
  if (points.length < 2) {
    chart = <p className="missing-note" data-testid="text-trend-empty">{t('trendNeedTwo')}</p>;
  } else {
    const minTime = points[0].time, maxTime = points[points.length - 1].time;
    let minValue = Math.min(...points.map((point) => point.value));
    let maxValue = Math.max(...points.map((point) => point.value));
    if (minValue === maxValue) { minValue -= 1; maxValue += 1; }
    const margin = (maxValue - minValue) * 0.12;
    minValue -= margin; maxValue += margin;
    const plotWidth = width - padLeft - padRight, plotHeight = height - padTop - padBottom;
    const sx = (time: number) => maxTime === minTime ? padLeft + plotWidth / 2 : padLeft + ((time - minTime) / (maxTime - minTime)) * plotWidth;
    const sy = (value: number) => padTop + (1 - (value - minValue) / (maxValue - minValue)) * plotHeight;
    const path = points.map((point, index) => `${index ? 'L' : 'M'}${sx(point.time).toFixed(1)} ${sy(point.value).toFixed(1)}`).join(' ');
    const ticks = [0, 1, 2, 3].map((index) => minValue + ((maxValue - minValue) * index) / 3);
    const last = points[points.length - 1], previous = points[points.length - 2];
    const diff = last.value - previous.value;
    const shortDate = (time: number) => formatDate(new Date(time).toISOString(), language, { year: '2-digit', month: 'short', day: 'numeric' });
    chart = <>
      <div className="trend-summary"><span>{t('trendLatest')}</span><strong data-testid="value-trend-latest">{fmt(last.value, language, 2)}{unit ? ` ${unit}` : ''}</strong><span>{diff > 0 ? '+' : ''}{fmt(diff, language, 2)} {t('trendVsPrevious')}</span></div>
      <svg viewBox={`0 0 ${width} ${height}`} className="trend-svg" role="img" aria-label={`${t('trendTitle')}: ${t(metric)}`} data-testid="chart-trend">
        {ticks.map((value) => <g key={value}><line className="trend-grid" x1={padLeft} x2={width - padRight} y1={sy(value)} y2={sy(value)} /><text className="trend-axis" x={padLeft - 8} y={sy(value) + 4} textAnchor="end">{fmt(value, language, 1)}</text></g>)}
        <path className="trend-line" d={path} fill="none" />
        {points.map((point, index) => <circle key={`${point.time}-${index}`} className={index === points.length - 1 ? 'trend-dot trend-dot-last' : 'trend-dot'} cx={sx(point.time)} cy={sy(point.value)} r={index === points.length - 1 ? 5 : 3.5} />)}
        <text className="trend-axis" x={padLeft} y={height - 8} textAnchor="start">{shortDate(minTime)}</text>
        <text className="trend-axis" x={width - padRight} y={height - 8} textAnchor="end">{shortDate(maxTime)}</text>
      </svg>
    </>;
  }
  return <section className="trend-card" data-testid="section-trend">
    <div className="section-head"><h2 className="section-title"><TrendingUp size={17} style={{ verticalAlign: 'middle', marginRight: 8 }} />{t('trendTitle')}</h2>
      <select className="input trend-select" value={metric} onChange={(event) => setMetric(event.target.value as TrendKey)} aria-label={t('trendMetric')} data-testid="select-trend-metric">{trendKeys.map((key) => <option value={key} key={key}>{t(key)}</option>)}</select></div>
    {chart}
  </section>;
}

function Dashboard({ records, latestRecord, settings, t, openNew, onOpen }: { records: RecordItem[]; latestRecord?: RecordItem; settings: Settings; t: (key: string) => string; openNew: () => void; onOpen: (id: string) => void }) {
  const latestScore = latestRecord ? estimateScores(latestRecord, settings.gender).pss : null;
  const level = latestScore === null ? '' : levelKey(latestScore);
  return (
    <section className="content">
      <div className="heading-row">
        <div><div className="eyebrow">{t('today')}</div><h1 className="page-heading">{t('greeting')}</h1><p className="lead">{t('dashboardIntro')}</p></div>
        {records.length > 0 && <button type="button" className="button button-primary" onClick={openNew} data-testid="button-new-folder"><FolderPlus size={17} />{t('newRecord')}</button>}
      </div>
      <div className="hero-panel">
        <div className="hero-copy"><div className="hero-overline">{t('latestLevel')}</div>
          {level ? <><h2 className="hero-title" data-testid="text-latest-level">{t(level)}</h2><p>{t('score')}: {fmt(latestScore ?? 0, settings.language)} · {latestRecord ? formatDate(latestRecord.createdAt, settings.language) : ''}</p></> :
            latestScore !== null ? <><h2 className="hero-title">{t('noLevel')}</h2><p>{t('score')}: {fmt(latestScore, settings.language)} · {latestRecord ? formatDate(latestRecord.createdAt, settings.language) : ''}</p></> :
            <><h2 className="hero-title">{latestRecord ? t('noScore') : t('today')}</h2><p>{latestRecord ? t('noScore') : t('dashboardIntro')}</p></>}
        </div>
        <div className="hero-score">
          <span className="score-caption">{t('latestPss')}</span>
          {latestScore !== null ? <>
            <div className="score-value" data-testid="value-latest-pss">{fmt(latestScore, settings.language)}</div>
            <div className="score-level" data-testid="text-latest-score-level">{t(level)}</div>
            <LevelProgress score={latestScore} language={settings.language} t={t} testId="progress-latest-level" className="hero-level-progress" />
            {level === 'possibleSteroid' && <p className="score-safety-note" data-testid="text-high-score-note">{t('highScoreNote')}</p>}
          </> :
            <div className="score-empty" data-testid="text-score-unavailable">{t('noScore')}</div>}
        </div>
      </div>
      {records.length > 0 && <TrendChart records={records} settings={settings} t={t} />}
      <div className="section-head"><h2 className="section-title">{t('folders')}</h2><span className="section-note">{t('newestFirst')} · {records.length}</span></div>
      {records.length === 0 ? <div className="empty-state" data-testid="empty-records"><div className="empty-icon"><Ruler size={21} /></div><h3>{t('noRecordsTitle')}</h3><p>{t('noRecords')}</p><button type="button" className="button button-primary" onClick={openNew} data-testid="button-create-first"><FolderPlus size={16} />{t('createFolder')}</button></div> :
        <div className="record-list">{records.map((record) => {
          const count = fieldKeys.filter((field) => record.values[field] != null).length;
          return <button type="button" className="record-card" key={record.id} onClick={() => onOpen(record.id)} data-testid={`card-record-${record.id}`} aria-label={`${t('openFolder')}: ${formatDate(record.createdAt, settings.language)}`}>
            <div className="record-date" data-testid={`text-record-date-${record.id}`}>{formatDate(record.createdAt, settings.language)}<small>{t('folder')}</small></div>
            <div className="record-value">{record.values.weight ? <>{fmt(record.values.weight, settings.language, 2)}<small>{t('kg')}</small></> : '—'}</div>
            <div className="record-value">{record.values.height ? <>{fmt(record.values.height, settings.language, 2)}<small>{t('cm')}</small></> : '—'}</div>
            <div className="record-count">{count} {count === 1 ? t('measurement') : t('measurements')}<ChevronRight className="record-arrow" size={17} /></div>
          </button>;
        })}</div>}
    </section>
  );
}

function DetailPage({ record, settings, t, openEdit, onDelete, goHome }: { record: RecordItem; settings: Settings; t: (key: string) => string; openEdit: () => void; onDelete: () => void; goHome: () => void }) {
  const estimate = estimateScores(record, settings.gender);
  const recordLevel = estimate.pss === null ? null : levelKey(estimate.pss);
  const required = settings.gender === 'female' ? ['height', 'neck', 'waist', 'hip'] : ['height', 'neck', 'waist'];
  const missing = required.filter((field) => record.values[field as FieldKey] === null);
  if (settings.gender === 'unspecified') missing.push('gender');
  const pssMissing = [...missing];
  if (record.values.weight === null) pssMissing.push('weight');
  return <section className="content">
    <div className="detail-top">
      <div><button type="button" className="button button-plain button-small" onClick={goHome} data-testid="button-back-journal"><ArrowLeft size={15} />{t('back')}</button><div className="eyebrow" style={{ marginTop: 22 }}>{t('recorded')}</div><h1 className="page-heading" data-testid="text-detail-date">{formatDate(record.createdAt, settings.language)}</h1></div>
      <div className="detail-actions"><button type="button" className="button button-soft" onClick={openEdit} data-testid="button-edit-record"><Activity size={15} />{t('edit')}</button><button type="button" className="button button-plain button-small" onClick={onDelete} data-testid="button-delete-record"><Trash2 size={15} />{t('delete')}</button></div>
    </div>
    <div className="detail-grid">
      <section className="measure-card"><h2>{t('measurementList')}</h2><div className="measurement-list">{fieldKeys.map((field) => {
        const value = record.values[field];
        return <div className="measurement-item" key={field}><span>{t(field)}</span><strong data-testid={`value-${field}`}>{value == null ? '—' : `${fmt(value, settings.language, 2)} ${field === 'weight' ? t('kg') : t('cm')}`}</strong></div>;
      })}</div></section>
      <section className="metrics-card"><h2>{t('estimates')}</h2>
        <Metric label={t('normalized')} value={estimate.normalized === null ? null : fmt(estimate.normalized, settings.language, 2)} t={t} testId="value-normalized-ffmi" />
        <Metric label={t('fat')} value={estimate.fat === null ? null : `${fmt(estimate.fat, settings.language, 1)}%`} sub={t('navyEstimate')} t={t} testId="value-estimated-fat" />
        <Metric label={t('pss')} value={estimate.pss === null ? null : fmt(estimate.pss, settings.language, 1)} sub={recordLevel ? t(recordLevel) : undefined} t={t} testId="value-record-pss" />
        {estimate.pss !== null && <LevelProgress score={estimate.pss} language={settings.language} t={t} testId="progress-record-level" />}
        {recordLevel === 'possibleSteroid' && <p className="score-safety-note" data-testid="text-high-score-note">{t('highScoreNote')}</p>}
        {estimate.fatTooLow && <p className="missing-note" data-testid="text-fat-too-low">{t('fatTooLow')}</p>}
        {estimate.pss === null && !estimate.fatTooLow && <p className="missing-note" data-testid="text-missing-inputs">{settings.gender === 'unspecified' ? t('bodyfatUnavailable') : `${t('needInputs')} ${missing.map((key) => t(key === 'gender' ? 'needGender' : key === 'height' ? 'needHeight' : key === 'neck' ? 'needNeck' : key === 'waist' ? 'needWaist' : key === 'hip' ? 'needHip' : key)).join(', ')}${missing.length && record.values.weight === null ? ` ${t('and')} ` : ''}${record.values.weight === null ? t('needWeight') : ''}${pssMissing.length ? '.' : ''}`}</p>}
        <div className="estimate-note">{t('estimateNote')}</div>
      </section>
    </div>
  </section>;
}

function Metric({ label, value, sub, t, testId }: { label: string; value: string | null; sub?: string; t: (key: string) => string; testId: string }) {
  return <div className="metric-tile"><div className="metric-name">{label}{sub && <span className="metric-sub">{sub}</span>}</div><div className="metric-value" data-testid={testId}>{value ?? t('notAvailable')}</div></div>;
}

function SettingsPage({ t, settings, updateSettings, exportBackup, copyBackup, restoreText, onImport, importInput, restoreError, restoreSuccess }: { copyBackup: () => void; restoreText: (text: string) => boolean; t: (key: string) => string; settings: Settings; updateSettings: (patch: Partial<Settings>) => void; exportBackup: () => void; onImport: (file?: File) => void; importInput: React.RefObject<HTMLInputElement | null>; restoreError: string; restoreSuccess: string }) {
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteValue, setPasteValue] = useState('');
  return <section className="content">
    <div className="heading-row"><div><div className="eyebrow">{t('navSettings')}</div><h1 className="page-heading">{t('settingsTitle')}</h1><p className="lead">{t('settingsLead')}</p></div></div>
    <section className="settings-card"><h2>{t('appearance')}</h2><p>{t('appearanceCopy')}</p>
      <div className="settings-row"><label htmlFor="theme-select">{t('appearance')}</label><select id="theme-select" className="input" value={settings.theme} onChange={(event) => updateSettings({ theme: event.target.value as Theme })} data-testid="select-theme"><option value="light">{t('lightMode')}</option><option value="dark">{t('darkMode')}</option></select></div>
    </section>
    <section className="settings-card"><h2>{t('profile')}</h2><p>{t('profileCopy')}</p>
      <div className="settings-row"><label htmlFor="gender-select">{t('gender')}</label><select id="gender-select" className="input" value={settings.gender} onChange={(event) => updateSettings({ gender: event.target.value as Gender })} data-testid="select-gender"><option value="unspecified">{t('unspecified')}</option><option value="male">{t('male')}</option><option value="female">{t('female')}</option></select></div>
    </section>
    <section className="settings-card"><h2>{t('language')}</h2><p>{t('languageCopy')}</p>
      <div className="settings-row"><label htmlFor="language-select"><Languages size={15} style={{ verticalAlign: 'middle', marginRight: 7 }} />{t('language')}</label><select id="language-select" className="input" value={settings.language} onChange={(event) => updateSettings({ language: event.target.value as Language })} data-testid="select-language">{languages.map((language) => <option value={language.id} key={language.id}>{language.name}</option>)}</select></div>
    </section>
    <section className="settings-card"><h2>{t('backup')}</h2><p>{t('backupCopy')}</p><div className="backup-row">
      <button type="button" className="button button-primary" onClick={exportBackup} data-testid="button-export-backup"><Download size={16} />{t('download')}</button>
      <button type="button" className="button button-soft" onClick={copyBackup} data-testid="button-copy-backup"><Copy size={16} />{t('copyBackup')}</button>
      <button type="button" className="button button-soft" onClick={() => importInput.current?.click()} data-testid="button-import-backup"><Upload size={16} />{t('restore')}</button>
      <button type="button" className="button button-soft" onClick={() => setPasteOpen((open) => !open)} data-testid="button-paste-restore"><ClipboardPaste size={16} />{t('pasteRestore')}</button>
      <input ref={importInput} type="file" hidden onChange={(event) => onImport(event.currentTarget.files?.[0])} data-testid="input-backup-file" />
    </div>
    {pasteOpen && <div className="paste-box"><label className="field-label" htmlFor="paste-backup">{t('pasteTitle')}</label><textarea id="paste-backup" className="input" value={pasteValue} onChange={(event) => setPasteValue(event.target.value)} placeholder={t('pastePlaceholder')} data-testid="input-paste-backup" /><div className="backup-row"><button type="button" className="button button-primary" disabled={!pasteValue.trim()} onClick={() => { if (restoreText(pasteValue)) { setPasteValue(''); setPasteOpen(false); } }} data-testid="button-apply-paste">{t('pasteApply')}</button><button type="button" className="button button-plain" onClick={() => setPasteOpen(false)}>{t('pasteClose')}</button></div></div>}
    <p style={{ margin: '14px 0 0', fontSize: 11 }}>{t('backupTip')}</p>
      {restoreError && <div className="notice notice-error" role="alert" data-testid="status-backup-error">{restoreError}</div>}
      {restoreSuccess && <div className="notice notice-success" role="status" data-testid="status-backup-success">{restoreSuccess}</div>}
    </section>
  </section>;
}

function RecordEditor({ editor, t, onClose, onSave, error }: { editor: { mode: 'new' | 'edit'; record?: RecordItem }; t: (key: string) => string; onClose: () => void; onSave: (values: Record<FieldKey, string>) => void; error: string }) {
  const initial = editor.record?.values ?? emptyMeasurements();
  const [values, setValues] = useState<Record<FieldKey, string>>(() => Object.fromEntries(fieldKeys.map((field) => [field, initial[field] == null ? '' : String(initial[field])])) as Record<FieldKey, string>);
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); onSave(values); };
  const title = editor.mode === 'new' ? t('newFolder') : t('editFolder');
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="modal" onSubmit={submit} aria-labelledby="record-dialog-title">
      <div className="modal-head"><div><h2 id="record-dialog-title" className="modal-title">{title}</h2><p className="modal-copy">{t(editor.mode === 'new' ? 'folderCopy' : 'editCopy')}</p></div><button type="button" className="icon-button" onClick={onClose} aria-label={t('cancel')} data-testid="button-close-editor"><X size={17} /></button></div>
      <div className="field-grid">{fieldKeys.map((field) => <label className="field-wrap" key={field}><span className="field-label">{t(field)}<span className="field-hint">{field === 'weight' ? t('kg') : t('cm')}</span></span><input className="input" type="text" inputMode="decimal" autoComplete="off" placeholder="—" value={values[field]} onChange={(event) => setValues((current) => ({ ...current, [field]: event.target.value }))} aria-label={`${t(field)} (${field === 'weight' ? t('kg') : t('cm')})`} data-testid={`input-${field}`} /></label>)}</div>
      {error && <div className="form-error" role="alert" data-testid="status-form-error">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-soft" onClick={onClose} data-testid="button-cancel-editor">{t('cancel')}</button><button type="submit" className="button button-primary" data-testid="button-save-record"><Check size={16} />{t(editor.mode === 'new' ? 'saveFolder' : 'saveChanges')}</button></div>
    </form>
  </div>;
}

function ConfirmDialog({ t, onCancel, onConfirm }: { t: (key: string) => string; onCancel: () => void; onConfirm: () => void }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}><section className="modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" style={{ maxWidth: 440 }}>
    <div className="modal-head"><div><h2 className="modal-title" id="delete-title">{t('deleteTitle')}</h2><p className="modal-copy">{t('deleteCopy')}</p></div><button type="button" className="icon-button" onClick={onCancel} aria-label={t('cancel')} data-testid="button-close-delete"><X size={17} /></button></div>
    <div className="modal-actions"><button type="button" className="button button-soft" onClick={onCancel} data-testid="button-cancel-delete">{t('keepFolder')}</button><button type="button" className="button button-danger" onClick={onConfirm} data-testid="button-confirm-delete"><Trash2 size={15} />{t('confirmDelete')}</button></div>
  </section></div>;
}

function NotFound({ t, goHome }: { t: (key: string) => string; goHome: () => void }) {
  return <section className="content"><div className="empty-state"><div className="empty-icon"><FolderPlus size={20} /></div><h3>{t('noRecordsTitle')}</h3><button type="button" onClick={goHome} className="button button-primary" data-testid="button-not-found-home"><ArrowLeft size={15} />{t('back')}</button></div></section>;
}

type LbRow = { uid: string; is_friend: boolean; nickname: string; avatar_path: string | null; pss: number | null; ffmi: number | null; fat: number | null; stats_updated_at: string | null; is_me: boolean };
type LbMessage = { kind: 'ok' | 'err'; text: string } | null;

const timeAgo = (iso: string | null, t: (key: string) => string): string => {
  if (!iso) return '';
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 1) return t('agoNow');
  if (minutes < 60) return t('agoM').replace('{n}', String(minutes));
  if (minutes < 1440) return t('agoH').replace('{n}', String(Math.floor(minutes / 60)));
  return t('agoD').replace('{n}', String(Math.floor(minutes / 1440)));
};

function Avatar({ path, name }: { path: string | null; name: string }) {
  return path ? <img className="lb-avatar" src={avatarUrl(path)} alt="" loading="lazy" /> : <span className="lb-avatar lb-avatar-empty">{name.slice(0, 1).toUpperCase() || '?'}</span>;
}

function LeaderboardsPage({ t, language, stats }: { t: (key: string) => string; language: Language; stats: ReturnType<typeof estimateScores> | null }) {
  const [scope, setScope] = useState<'friends' | 'fof'>('friends');
  const [rows, setRows] = useState<LbRow[] | null>(null);
  const [me, setMe] = useState<{ nickname: string | null; avatar_path: string | null } | null>(null);
  const [nick, setNick] = useState('');
  const [msg, setMsg] = useState<LbMessage>(null);
  const [code, setCode] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [account, setAccount] = useState<Account | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pwSet, setPwSet] = useState(() => { try { return localStorage.getItem('fitness-recorder.pw-set.v1') === '1'; } catch { return false; } });
  const [changingPw, setChangingPw] = useState(false);
  const markPw = () => { setPwSet(true); setChangingPw(false); try { localStorage.setItem('fitness-recorder.pw-set.v1', '1'); } catch { /* ignore */ } };
  const photoInput = useRef<HTMLInputElement>(null);
  const errText = (error: unknown) => {
    const m = error instanceof Error ? error.message : '';
    const map: Record<string, string> = { network: 'lbNetwork', nickname_taken: 'lbNickTaken', invalid_or_expired: 'lbCodeInvalid', own_code: 'lbOwnCode', too_big: 'lbTooBig', bad_image: 'lbBadImage' };
    if (map[m]) return t(map[m]);
    if (/invalid login/i.test(m)) return t('acctBadCreds');
    if (/already (been )?registered|email_exists/i.test(m)) return t('acctEmailUsed');
    if (/at least|weak/i.test(m)) return t('acctShort');
    if (/rate limit|too many/i.test(m)) return t('acctRate');
    if (/captcha/i.test(m)) return t('acctCaptcha');
    return t('lbError');
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await rpc('ensure_profile');
        if (stats) await syncStats(stats.pss, stats.normalized, stats.fat);
        const [profile, list, acct] = await Promise.all([getMyProfile(), rpc<LbRow[]>('get_leaderboard', { p_scope: scope }), getAccount()]);
        if (!alive) return;
        setMe(profile); setAccount(acct); setNick((current) => current || profile?.nickname || ''); setRows(list ?? []);
      } catch (error) { if (alive) { setRows((current) => current ?? []); setMsg({ kind: 'err', text: errText(error) }); } }
    })();
    return () => { alive = false; };
  }, [scope, version]);

  const run = async (job: () => Promise<string | void>) => {
    setBusy(true); setMsg(null);
    try { const text = await job(); setMsg({ kind: 'ok', text: text || t('lbSaved') }); setVersion((v) => v + 1); }
    catch (error) { setMsg({ kind: 'err', text: errText(error) }); }
    finally { setBusy(false); }
  };
  const saveNick = () => run(async () => { await rpc('set_nickname', { p_nickname: nick }); });
  const pickPhoto = (file?: File) => { if (file) run(async () => { await uploadAvatar(file); }); if (photoInput.current) photoInput.current.value = ''; };
  const makeCode = () => run(async () => { const result = await rpc<{ code: string }[]>('create_invite'); setCode(result[0].code); return t('lbCodeExpires'); });
  const copyCode = async () => { if (code && await copyText(`${t('lbShareText')} ${code}`)) setMsg({ kind: 'ok', text: t('lbCopied') }); };
  const linkEmail = () => run(async () => { await updateAccount({ email: email.trim() }); return t('acctVerifyNeeded').replace('{email}', email.trim()); });
  const setPw = () => run(async () => { await updateAccount({ password }); setPassword(''); markPw(); return t('acctPwSaved'); });
  const signIn = () => run(async () => { await signInWithPassword(email.trim(), password); markPw(); setPassword(''); setNick(''); setCode(null); });
  const pendingEmail = account?.pending ?? null;
  useEffect(() => {
    if (!pendingEmail) return;
    const check = async () => {
      try {
        const next = await getAccount();
        setAccount(next);
        if (!next.pending && next.email && !next.anonymous) setMsg({ kind: 'ok', text: t('acctVerified') });
      } catch { /* offline: try again later */ }
    };
    const timer = window.setInterval(check, 4000);
    document.addEventListener('visibilitychange', check);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, [pendingEmail]);
  const linked = !!account && !account.anonymous && !!account.email;
  const removeFriend = (row: LbRow) => { if (window.confirm(t('lbRemoveConfirm').replace('{name}', row.nickname))) run(async () => { await rpc('remove_friend', { p_uid: row.uid }); return t('lbRemoved'); }); };
  const deleteCode = () => run(async () => { await rpc('delete_invite'); setCode(null); return t('lbCodeDeleted'); });
  const redeem = () => run(async () => {
    const friend = await rpc<string | null>('redeem_invite', { p_code: codeInput });
    setCodeInput('');
    return `${t('lbFriendAdded')} ${friend ?? ''}`.trim();
  });

  return <section className="content">
    <div className="heading-row"><div><div className="eyebrow">{t('navLeaderboards')}</div><h1 className="page-heading">{t('lbTitle')}</h1><p className="lead">{t('lbLead')}</p></div></div>
    <div className="lb-tabs" role="tablist">
      {(['friends', 'fof'] as const).map((key) => <button key={key} type="button" role="tab" aria-selected={scope === key} className={`lb-tab ${scope === key ? 'active' : ''}`} onClick={() => setScope(key)} data-testid={`tab-lb-${key}`}>{t(key === 'friends' ? 'lbFriends' : 'lbFof')}</button>)}
    </div>
    {msg && <div className={`notice ${msg.kind === 'err' ? 'notice-error' : 'notice-success'}`} role="status" data-testid="status-lb">{msg.text}</div>}
    {me && !me.nickname && <div className="notice notice-error" data-testid="text-lb-need-nick">{t('lbNeedNick')}</div>}
    <div className="lb-list" data-testid="list-leaderboard">
      {rows !== null && rows.length === 0 && <p className="missing-note">{t('lbEmpty')}</p>}
      {(rows ?? []).map((row, index) => <div className={`lb-row ${row.is_me ? 'lb-me' : ''}`} key={row.uid}>
        <span className="lb-rank">{index + 1}</span>
        <Avatar path={row.avatar_path} name={row.nickname} />
        <div className="lb-main"><strong>{row.nickname}{row.is_me && <em>{t('lbYou')}</em>}</strong><small>{timeAgo(row.stats_updated_at, t)}</small></div>
        <div className="lb-stat lb-pss"><b>{row.pss === null ? '—' : fmt(row.pss, language, 1)}</b><small>PSS</small></div>
        <div className="lb-stat"><b>{row.ffmi === null ? '—' : fmt(row.ffmi, language, 1)}</b><small>FFMI</small></div>
        <div className="lb-stat"><b>{row.fat === null ? '—' : `${fmt(row.fat, language, 1)}%`}</b><small>{t('lbFat')}</small></div>
        {row.is_friend ? <button type="button" className="lb-x" disabled={busy} onClick={() => removeFriend(row)} aria-label={`${t('lbRemoveFriend')}: ${row.nickname}`} title={t('lbRemoveFriend')} data-testid={`button-remove-friend-${row.uid}`}><X size={14} /></button> : <span className="lb-x-spacer" />}
      </div>)}
    </div>
    <section className="settings-card"><h2>{t('lbAddFriend')}</h2>
      <div className="backup-row">
        <button type="button" className="button button-primary" disabled={busy} onClick={makeCode} data-testid="button-make-code"><UserPlus size={16} />{t('lbCodeIs')}</button>
        {code && <><span className="lb-code" data-testid="text-invite-code">{code}</span><button type="button" className="button button-soft" onClick={copyCode} data-testid="button-copy-code"><Copy size={16} />{t('lbCopy')}</button><button type="button" className="lb-x" disabled={busy} onClick={deleteCode} aria-label={t('lbDeleteCode')} title={t('lbDeleteCode')} data-testid="button-delete-code"><X size={14} /></button></>}
      </div>
      <div className="lb-form" style={{ marginTop: 14 }}>
        <input className="input" value={codeInput} onChange={(event) => setCodeInput(event.target.value)} placeholder={t('lbEnterCode')} maxLength={16} autoCapitalize="characters" data-testid="input-friend-code" />
        <button type="button" className="button button-soft" disabled={busy || !codeInput.trim()} onClick={redeem} data-testid="button-redeem-code">{t('lbAdd')}</button>
      </div>
    </section>
    <section className="settings-card"><h2>{t('lbNickLabel')}</h2>
      <div className="lb-form">
        <input className="input" value={nick} onChange={(event) => setNick(event.target.value)} placeholder={`${t('lbNickLabel')}:`} maxLength={20} data-testid="input-nickname" />
        <button type="button" className="button button-primary" disabled={busy || nick.trim().length < 2} onClick={saveNick} data-testid="button-save-nickname">{t('lbSave')}</button>
      </div>
      <p style={{ margin: '18px 0 10px' }}>{t('lbPhoto')} · {t('lbPhotoHint')}</p>
      <div className="backup-row">
        <Avatar path={me?.avatar_path ?? null} name={me?.nickname ?? nick} />
        <button type="button" className="button button-soft" disabled={busy} onClick={() => photoInput.current?.click()} data-testid="button-pick-photo"><Camera size={16} />{t('lbPhoto')}</button>
        <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => pickPhoto(event.currentTarget.files?.[0])} data-testid="input-photo" />
      </div>
    </section>
    <section className="settings-card"><h2>{t('acctTitle')}</h2>
      {pendingEmail && <div className="notice notice-error" role="alert" data-testid="text-verify-needed">{t('acctVerifyNeeded').replace('{email}', pendingEmail)}</div>}
      <p>{linked ? `${t('acctLinked')}: ${account?.email}` : account?.pending ? `${t('acctPendingNote')} ${account.pending}` : t('acctLead')}</p>
      {linked && pwSet && !changingPw ? <div className="lb-form"><input className="input" type="password" value="••••••••" disabled readOnly aria-label={t('acctPassword')} data-testid="input-password-set" /><button type="button" className="button button-soft" onClick={() => setChangingPw(true)} data-testid="button-change-password">{t('acctChangePw')}</button></div> : linked ? <div className="lb-form">
        <input className="input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t('acctPassword')} autoComplete="new-password" data-testid="input-set-password" />
        <button type="button" className="button button-primary" disabled={busy || password.length < 6} onClick={setPw} data-testid="button-set-password">{t(pwSet ? 'lbSave' : 'acctSetPw')}</button>
      </div> : <div className="lb-form">
        <input className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t('acctEmail')} autoComplete="email" data-testid="input-link-email" />
        <button type="button" className="button button-primary" disabled={busy || !email.includes('@')} onClick={linkEmail} data-testid="button-link-email">{t('acctLinkBtn')}</button>
      </div>}
      <details style={{ marginTop: 16 }}><summary style={{ cursor: 'pointer', fontSize: 13 }}>{t('acctSignInTitle')}</summary>
        <div className="lb-form" style={{ marginTop: 12, flexWrap: 'wrap' }}>
          <input className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t('acctEmail')} autoComplete="email" />
          <input className="input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t('acctPassword')} autoComplete="current-password" />
          <button type="button" className="button button-soft" disabled={busy || !email.includes('@') || password.length < 6} onClick={signIn} data-testid="button-sign-in">{t('acctSignIn')}</button>
        </div>
      </details>
    </section>
  </section>;
}

function App() {
  return <WouterRouter hook={useHashLocation}><ErrorBoundary><AppRoot /></ErrorBoundary></WouterRouter>;
}

export default App;
