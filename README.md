# Control de activación 911

App web para registrar en vivo degustaciones y ventas de cerveza 911 durante la activación.

## Links

- Selector de rol: `index.html`
- Saray: `saray/index.html`
- Juliana: `juliana/index.html`
- Admin: `admin/index.html`

Los tres están conectados en tiempo real: cualquier registro hecho desde cualquiera de los tres aparece al instante en los demás.

## Cómo funciona

La app usa Firebase Firestore (proyecto `rubik-intelligence`) como base de datos compartida, en la colección `activacion911_registros`. No requiere login ni cuenta para ninguna de las promotoras ni para el admin: cada link abre directo a su vista.

Para que la sincronización funcione, la colección `activacion911_registros` debe tener esta regla publicada en Firestore (Firebase Console → Firestore Database → Rules):

```
match /activacion911_registros/{docId} {
  allow read, write: if true;
}
```

## Estructura

```
index.html        -> selector de rol (Saray / Juliana)
saray/index.html   -> vista de Saray (promotora-1)
juliana/index.html -> vista de Juliana (promotora-2)
admin/index.html   -> vista de Admin (ve números, % y puede eliminar)
css/styles.css     -> estilos compartidos
js/app.js          -> lógica compartida (lee window.ASSET_BASE y window.FORCED_ROLE)
```
