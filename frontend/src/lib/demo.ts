// `vite --mode demo`: sunucusuz tanıtım sürümü (src/demo). Diğer modlarda derlemeye girmez.
export const DEMO = import.meta.env.MODE === 'demo'

// Şeritteki "sürprizi açmayı dene" bağlantısının gittiği, hedefi ziyaretçi olan grup.
export const MY_SURPRISE_ID = 'can-dogum-gunu'

// Uygulama içinde bağlantısı olmayan ekranlar: dışarıdan gelen davet ve arkadaşlık linkleri.
export const DEMO_INVITE_PATH = '/invite/demo-mert-yeni-is'
export const DEMO_FRIEND_PATH = '/f/deniz'
