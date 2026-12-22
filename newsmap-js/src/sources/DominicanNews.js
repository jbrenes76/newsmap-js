export const edition = "DO_es-419";
export const labels = {
    world: "Mundo", nation: "República Dominicana", business: "Economía",
    technology: "Tecnología", entertainment: "Cultura", sports: "Deportes",
    science: "Ciencia y ambiente", health: "Salud"
};
let inFlight;
export async function getSnapshot() {
    if (!inFlight) {
        inFlight = fetch("/api/news", { headers: { Accept: "application/json" } })
            .then(async response => {
                if (!response.ok) throw Error("No se pudo actualizar el mapa");
                const snapshot = await response.json();
                if (snapshot.edition !== edition || !snapshot.categories || !Array.isArray(snapshot.sourceStatus)) throw Error("Respuesta de noticias inválida");
                return snapshot;
            })
            .finally(() => { inFlight = null; });
    }
    return inFlight;
}
