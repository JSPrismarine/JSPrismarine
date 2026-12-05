/** The client a Bedrock login says it runs on, from its client data. */
export default class Device {
    public inputMode = 0;
    public id = '';
    public os = 0;
    public model = '';
    public guiScale = 0;
    /** The game version the client reported, such as `1.26.50`, or undefined when it reported none. */
    public gameVersion?: string;

    public constructor(args: {
        id: string;
        model: string;
        os: number;
        inputMode: number;
        guiScale: number;
        gameVersion?: string;
    }) {
        const { id, model, os, inputMode, guiScale, gameVersion } = args;

        this.id = id;
        this.model = model;
        this.os = os;
        this.inputMode = inputMode;
        this.guiScale = guiScale;
        this.gameVersion = gameVersion;
    }
}
