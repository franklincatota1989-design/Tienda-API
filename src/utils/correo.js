// Envío de correos con Resend por HTTPS (Railway bloquea SMTP en los planes gratis).
// Sin RESEND_API_KEY (en tu PC) no se envía nada: el contenido se muestra en la consola.
async function enviarCorreo({ para, asunto, html, texto }) {
    const clave = process.env.RESEND_API_KEY;
    if (!clave) {
        console.log(`\n📧 [correo de prueba] Para: ${para}\n   Asunto: ${asunto}\n   ${texto}\n`);
        return;
    }
    const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            from: process.env.CORREO_REMITENTE || 'Jeymi Store <onboarding@resend.dev>',
            to: [para],
            subject: asunto,
            html,
            text: texto,
        }),
    });
    if (!r.ok) {
        throw new Error(`Resend respondió ${r.status}: ${await r.text()}`);
    }
}

module.exports = { enviarCorreo };