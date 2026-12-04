// ==================== PANTALLA DE CARGA DE LA INTRO ====================
// Se carga en el <head> de las páginas con intro. Tapa la página con los primeros
// fotogramas del vídeo, haciendo palpitar la luz, hasta que el vídeo de intro y
// el resto de la página están listos. Entonces arranca el vídeo desde el principio.
(function () {
    const LATIDO = 1600;          // ms, igual que la animación en style.css
    const ESPERA_MAXIMA = 20000;  // ms, para no dejar a nadie atrapado con mala conexión
    const root = document.documentElement;

    const frames = [1, 3, 5, 7].map(n =>
        `<image class="intro-frame intro-frame-${n}" href="./src/intro/frame-${n}.webp" width="1920" height="1080"/>`
    ).join('');

    // Mismo encuadre que el vídeo (object-fit: cover) gracias a "xMidYMid slice"
    const loader = document.createElement('div');
    loader.id = 'intro-loader';
    loader.setAttribute('role', 'status');
    loader.setAttribute('aria-label', 'Cargando');
    loader.innerHTML = `
        <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <defs>
                <radialGradient id="intro-halo-luz">
                    <stop offset="0" stop-color="#dbe8bc" stop-opacity="0.55"/>
                    <stop offset="0.35" stop-color="#b7c894" stop-opacity="0.22"/>
                    <stop offset="1" stop-color="#b7c894" stop-opacity="0"/>
                </radialGradient>
            </defs>
            ${frames}
            <circle class="intro-halo" cx="955" cy="540" r="260" fill="url(#intro-halo-luz)"/>
        </svg>`;

    root.classList.add('intro-cargando');
    root.appendChild(loader);

    const esperar = ms => new Promise(resolve => setTimeout(resolve, ms));

    const paginaCargada = () => new Promise(resolve => {
        if (document.readyState === 'complete') return resolve();
        window.addEventListener('load', resolve, { once: true });
    }).then(() => document.fonts && document.fonts.ready);

    // El vídeo de intro se descarga entero antes de empezar
    const cargarIntro = video => {
        const original = video.querySelector('source').src;

        const usar = src => new Promise(resolve => {
            video.addEventListener('loadedmetadata', resolve, { once: true });
            video.addEventListener('error', resolve, { once: true });
            video.preload = 'auto';
            video.src = src;
            video.load();
        });

        return fetch(original)
            .then(respuesta => {
                if (!respuesta.ok) throw new Error(respuesta.status);
                return respuesta.blob();
            })
            .then(blob => usar(URL.createObjectURL(blob)))
            .catch(() => usar(original));
    };

    // Vídeos de fondo: basta con que puedan reproducirse sin cortes
    const cargarFondo = video => new Promise(resolve => {
        if (video.readyState >= 4) return resolve();
        video.addEventListener('canplaythrough', resolve, { once: true });
        video.addEventListener('error', resolve, { once: true });
        video.querySelectorAll('source').forEach(s => s.addEventListener('error', resolve, { once: true }));

        // Si el navegador bloquea la reproducción automática (ahorro de batería), no esperar
        const intento = video.play();
        if (intento) intento.catch(e => { if (e.name === 'NotAllowedError') resolve(); });
    });

    // Terminar el latido en curso: acaba en el primer fotograma, donde empieza el vídeo
    const finDelLatido = () => new Promise(resolve => {
        loader.querySelector('.intro-halo').addEventListener('animationiteration', resolve, { once: true });
        setTimeout(resolve, LATIDO + 100);
    });

    const quitar = () => {
        loader.classList.add('fuera');
        root.classList.remove('intro-cargando');
        setTimeout(() => loader.remove(), 200);
    };

    const empezar = video => {
        if (!video) return quitar();

        // En una pestaña en segundo plano, esperar a que se vea
        if (document.hidden) {
            document.addEventListener('visibilitychange', () => empezar(video), { once: true });
            return;
        }

        // Si el vídeo no puede reproducirse, saltar la intro como si hubiera terminado
        const saltar = () => {
            video.pause(); // que no arranque tarde, ya escondido
            video.dispatchEvent(new Event('ended'));
            quitar();
        };

        video.currentTime = 0;
        Promise.race([
            video.play(),
            esperar(4000).then(() => { throw new Error('sin respuesta'); })
        ]).then(quitar, saltar);
    };

    document.addEventListener('DOMContentLoaded', () => {
        const intro = document.getElementById('introVideo');
        const fondos = [...document.querySelectorAll('video[autoplay]')];

        const todo = Promise.all([
            paginaCargada(),
            intro && cargarIntro(intro),
            ...fondos.map(cargarFondo)
        ]);

        Promise.race([todo, esperar(ESPERA_MAXIMA)])
            .then(finDelLatido)
            .then(() => empezar(intro));
    });
})();
