import { describe, expect, it } from 'vitest';
import { CrewTalk } from './crewTalk';

describe('what the crew tell each other', () => {
    it('takes time to say', () => {
        const talk = new CrewTalk(1500);
        talk.sayWeapons([{ charged: true, parameters: { maxRange: 5 } }], 1000);

        expect(talk.heardWeapons(2400)).toEqual([]);
        expect(talk.heardWeapons(2500)).toEqual([{ charged: true, parameters: { maxRange: 5 } }]);
    });

    it('is only news once', () => {
        const talk = new CrewTalk(1000);
        talk.sayWeapons([{ charged: false, parameters: {} }], 0);
        talk.sayWeapons([{ charged: false, parameters: {} }], 900);
        talk.sayWeapons([{ charged: true, parameters: {} }], 1200);

        expect(talk.heardWeapons(1100)[0].charged).toBe(false);
        expect(talk.heardWeapons(2200)[0].charged).toBe(true);
    });

    it('has requests for power stand for the most asked for, until they\'re not repeated', () => {
        const talk = new CrewTalk(1000);
        talk.askForPower('helm', 3, 0);
        talk.askForPower('helm', 5, 500);
        talk.askForPower('helm', 4, 800);

        expect(talk.heardPowerRequests(900)).toEqual([]);
        expect(talk.heardPowerRequests(1000)).toMatchObject([{ system: 'helm', level: 5 }]);
        expect(talk.heardPowerRequests(60_000)).toEqual([]);
    });
});
