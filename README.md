# Rumbo Sur

Juego de motos en tercera persona inspirado en la Patagonia argentina. El recorrido es ficticio. Se usa una versión optimizada del archivo CFMOTO 700 CL-X Adventure R7.blend y un piloto creado para este juego.

En asfalto, la 700CL-X Adventure de 70 CV puede alcanzar los **180 km/h** de la [ficha técnica de CFMOTO](https://www.cfmotoschweiz.ch/wp-content/uploads/700CL-X-Adventure.pdf#page=1). La aceleración y el agarre se ajustaron para el juego. En ripio se conserva la resistencia adicional y el piloto se levanta sobre los estribos. Al pasar por desniveles flexiona las piernas. Vuelve a sentarse cuando la moto se detiene o regresa al asfalto.

## Para jugar

Abrí **Rumbo Sur.html** con Chrome u otro navegador con WebGL 2 y aceleración gráfica. El archivo ejecutable incluye la moto, los escenarios, las fuentes y el sonido. Funciona sin servidor y sin conexión.

En la Ruta del Lago podés seguir por el asfalto o tomar el desvío señalizado a la derecha cerca del km 0,45. Los dos caminos se reúnen antes de entrar en el Bosque Andino. Cruzá el puente, subí al Paso del Viento y terminá los 8,4 km en el Valle del Cóndor. Los puntos naranjas del mapa indican de qué lado está el obstáculo. Hay 80 obstáculos distribuidos entre los dos caminos. En cada partida encontrás los correspondientes a tu recorrido. Los impactos reducen la velocidad y cortan la racha. Al tercer impacto, la moto sufre una avería mecánica y termina el viaje. Reubicar la moto o cambiar de etapa conserva los daños. Para empezar de cero, elegí **Reintentar**. Solo las llegadas a la meta cuentan para el récord. El mejor tiempo queda guardado en el navegador si admite almacenamiento local para archivos.

| Acción | Tecla |
| --- | --- |
| Acelerar | W o ↑ |
| Frenar | S, ↓ o barra espaciadora |
| Inclinarse y girar | A y D, o ← y → |
| Alternar las tres distancias de cámara | C |
| Reubicar la moto sobre el camino | R |
| Pausar o continuar | P o Esc |
| Activar o silenciar el sonido | M |
| Pantalla completa | F |

En pantalla táctil podés mantener presionadas dos flechas a la vez para acelerar y doblar. Conviene jugar en horizontal.

## Visor 3D

Elegí **Ver moto 3D** en el menú o presioná **V**. Podés alternar entre **Solo moto**, **Piloto sentado** y **Piloto de pie** sin perder el ángulo elegido. Arrastrá para girar y usá la rueda, un gesto con dos dedos o los botones + y − para acercarte o alejarte. El botón derecho permite desplazar la vista. También podés activar el giro automático. Presioná R para recuperar el encuadre inicial y Esc para volver al menú.

## Cómo compilar el proyecto

Desde la carpeta descomprimida, con Node.js y npm instalados, ejecutá

```sh
npm ci
npm test
npm run build
```

Las pruebas simulan los dos caminos, la velocidad máxima, el cambio de postura, los impactos y el reinicio de la partida. El resultado de la compilación se guarda en **dist/Rumbo Sur.html**. La instalación inicial de dependencias requiere acceso a npm si los paquetes no están en la caché local. La compilación se probó con Node.js 24.

## Archivos editables

- **main.js** integra la cámara, la interfaz, los controles y la animación.
- **vehicle.js** arma la moto, el piloto y el equipo de aventura. Calcula la posición de codos y rodillas conservando la longitud de los miembros y el contacto con el manillar y los estribos.
- **moto.bin** y **moto.json** contienen geometría, normales e información de color por grupo. Las ruedas y la dirección se mueven por separado.
- **physics.js** regula la aceleración, el frenado, la asistencia en curvas y el agarre. El manejo es de estilo arcade.
- **studio.js** contiene la cámara orbital, la iluminación y los controles del visor.
- **course.js** distribuye los obstáculos y simula el tránsito con una semilla reproducible.
- **events.js** construye los modelos de los vehículos y obstáculos.
- **ride.test.js** comprueba los recorridos y el funcionamiento de las colisiones.
- **land.js** genera caminos, relieve, cielo, lago y montañas.
- **scene.js** distribuye vegetación, rocas, señales y estructuras del puente.
- **audio.js** sintetiza el sonido con Web Audio.
- **frame.html** contiene el menú, los indicadores y los controles táctiles.
- **build.cjs** empaqueta todo en un HTML.

### Regenerar la moto desde Blender

Este paso es opcional. La geometría ya está incluida en el proyecto. El archivo de Blender original sigue en la carpeta de la revisión 7. Para volver a exportarlo con Blender 5.2 en macOS, ejecutá el siguiente comando desde la carpeta del código, reemplazando la ruta del archivo de entrada.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --disable-autoexec "/ruta/CFMOTO 700 CL-X Adventure R7.blend" --python-exit-code 1 -P bike.py
npm run build
```

El script reemplaza moto.bin y moto.json. La exportación usa el primer fotograma, agrupa los materiales y simplifica las mallas sin guardar cambios en el archivo de Blender.

## Componentes de terceros

El HTML incorpora Three.js y fflate bajo licencia MIT, y Barlow y Barlow Condensed bajo la licencia SIL Open Font License. Los avisos de licencia están incluidos al final del archivo compilado.
