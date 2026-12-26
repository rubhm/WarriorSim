import { WorkerEvent } from './shared/enums';
import { getSetting } from './shared/utils';

const MAX_WORKERS = 10;
export class SimulationWorkers {
	maxWorkers: number;
	states: any[] = [];
	workers: any[] = [];
	update: any;
	finish: any;

	// spreadsheet stuff
	parallel: boolean = false;
	counter: number = 0;
	maxCounter: number = 0;
	data: any;
	itemData: any;
	iterations: number = 0;
	runId = 0;

	constructor() {
		this.maxWorkers = Math.max(Math.min(MAX_WORKERS, navigator.hardwareConcurrency || MAX_WORKERS), 7);
		for (let i = 0; i < this.maxWorkers; i++) {
			let worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
			worker.onerror = err => {
				console.log(err);
				worker.terminate();
			};
			worker.onmessage = (event: any) => {
				if (event.data.runId !== this.runId) return;
				const type = event.data.event;
				this.states[i] = event.data;
				switch (type) {
					case WorkerEvent.Update:
						// update
						this.update(this.states);
						break;
					case WorkerEvent.Finished:
						if (this.states.every(state => state.event === WorkerEvent.Finished)) {
							// all threads done
							if (!this.parallel) this.finish(this.states);
							else {
								if (this.counter >= this.maxCounter) this.finish(this.states);
								else {
									this.update(this.states);
									this.compareItems();
								}
							}
						}
						break;
					default:
						worker.terminate();
				}
			};
			this.workers.push(worker);
		}
	}

	private resetStates(active: number) {
		this.runId++;
		this.states = Array.from({ length: this.maxWorkers }, (_, i) => ({
			progress: i < active ? 0 : 1, dmg: 0, threat: 0, dmgtaken: 0, tmi: 0, duration: 0, iterations: 0,
			event: i < active ? WorkerEvent.Update : WorkerEvent.Finished,
		}));
	}

	start(data: any, update: any, finish: any) {
		this.parallel = false;
		this.update = update;
		this.finish = finish;
		const iterations = Math.max(1, Math.floor(Number(getSetting(data.settings, 'simulations').value) || 1));
		const active = Math.min(iterations, this.workers.length);
		this.resetStates(active);
		for (let i = 0; i < active; i++) {
			const count = Math.floor(iterations / active) + (i < iterations % active ? 1 : 0);
			this.workers[i].postMessage({ data: { ...data, iterations: count }, runId: this.runId });
		}
	}

	startVariants(data: any, variants: any[], update: any, finish: any) {
		this.parallel = false;
		this.update = update;
		this.finish = finish;
		if (variants.length > this.workers.length) throw new Error('Too many simulation variants');
		const iterations = Math.max(1, Math.floor(Number(getSetting(data.settings, 'simulations').value) || 1));
		this.resetStates(variants.length);
		variants.forEach((custom, i) => this.workers[i].postMessage({ data: { ...data, custom, iterations }, runId: this.runId }));
	}
	compareItems(data?: any, iterations?: number, update?: any, finish?: any) {
		this.parallel = true;
		if (update) this.update = update;
		if (finish) this.finish = finish;
		if (iterations) this.iterations = iterations;
		if (data) {
			this.counter = 0;
			this.data = data;
			this.data.iterations = this.iterations;
			this.itemData = this.data.test_slot.includes('enchant') ? this.data.enchants[this.data.test_slot] : this.data.items[this.data.test_slot];
			this.maxCounter = this.itemData.length;
		}
		if (data && data.threshold) {
			this.itemData = this.itemData.filter((item: any) => item.dps > data.threshold);
			this.maxCounter = this.itemData.length;
		}
		if (data && data.pinned) {
			this.itemData = this.itemData.filter((item: any) => item.pinned);
			this.maxCounter = this.itemData.length;
		}

		const active = Math.min(this.maxWorkers, Math.max(0, this.maxCounter - this.counter));
		this.resetStates(active);
		if (active === 0) {
			this.finish(this.states);
			return;
		}

		for (let i = 0; i < active; i++) {
			this.workers[i].postMessage({ data: this.data, test_item: this.itemData[i + this.counter], runId: this.runId });
		}

		this.counter += this.maxWorkers;
	}
}
