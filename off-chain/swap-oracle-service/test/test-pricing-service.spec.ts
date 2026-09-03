import container from "../src/factory/serviceContainer";
import {ConfigField, HealthStatus, TYPES} from "../src/types/common";
import {MockRedisCacheService} from "./mock/MockRedisCacheService";
import {ConfigUtil} from "../src/utils/configUtil";
import PythPricingService from "../src/service/pricing/pythPricingService";
import ISwapRateService from "../src/service/swap/ISwapRateService";
import {assert} from "chai";


describe('Pricing Service testcases', () => {

    before(() => {
        if (!process.env.HERMES_API_KEY) {
            assert.fail('HERMES_API_KEY must be set: these testcases read live Hermes price feeds, which reject unauthenticated requests');
        }
    })

    let pricingService: PythPricingService;
    beforeEach(async () => {
        const serviceConfig = container.get<ConfigUtil>(TYPES.ConfigUtil).get<any>(ConfigField.PRICING_SERVICES);
        const swapRateService = container.get<ISwapRateService>(TYPES.SwapRateService);
        pricingService = new PythPricingService(serviceConfig[0])
        pricingService.setCacheService(new MockRedisCacheService())
        pricingService.setSwapRateService(swapRateService)
        pricingService.init()
    })

    it("Should be able to get swap rate", async()=> {
        console.log("Get price rate")
        const swapRateResult = await pricingService.retrieveSwapRate();
        assert.isNotNull(swapRateResult)
        assert.isNotNull(swapRateResult.swapRate, 'swapRate should not be null');
        assert.isNotNull(swapRateResult.solPriceUsd, 'solPriceUsd should not be null');
        assert.isNotNull(swapRateResult.twozPriceUsd, 'twozPriceUsd should not be null');
        assert.isNotNull(swapRateResult.last_price_update, 'last_price_update should not be null');

        assert.isNumber(swapRateResult.swapRate, 'swapRate should be a number');
        assert.isNumber(swapRateResult.solPriceUsd, 'solPriceUsd should be a number');
        assert.isNumber(swapRateResult.twozPriceUsd, 'twozPriceUsd should be a number');
        assert.isString(swapRateResult.last_price_update, 'last_price_update should be a string');
        
        // Verify publishTime fields are present
        assert.isNumber(swapRateResult.publishTime, 'publishTime should be a number');
        assert.isNumber(swapRateResult.solPublishTime, 'solPublishTime should be a number');
        assert.isNumber(swapRateResult.twozPublishTime, 'twozPublishTime should be a number');
        
        // Verify publishTime is recent (within last 2 minutes for live Hermes)
        const nowUnix = Math.floor(Date.now() / 1000);
        const age = nowUnix - swapRateResult.publishTime!;
        assert.isTrue(age >= 0 && age < 120, `publishTime should be recent (age: ${age}s)`);
    })


    it("Should be able to get health", async()=>{
        console.log("Get health")
        const healthResult = await pricingService.getHealth();
        assert.isNotNull(healthResult)
        assert.isNotNull(healthResult.status, 'status should not be null');
        assert.isNotNull(healthResult.serviceType, 'serviceType should not be null');
        assert.isTrue(healthResult.hermes_connected, 'hermes_connected should be true');
    })


})


describe('Pricing Service Hermes authentication', () => {

    let serviceConfig: any;
    let swapRateService: ISwapRateService;
    const savedApiKey = process.env.HERMES_API_KEY;

    const buildService = () => {
        const pricingService = new PythPricingService(serviceConfig[0]);
        pricingService.setCacheService(new MockRedisCacheService());
        pricingService.setSwapRateService(swapRateService);
        pricingService.init();
        return pricingService;
    }

    beforeEach(() => {
        serviceConfig = container.get<ConfigUtil>(TYPES.ConfigUtil).get<any>(ConfigField.PRICING_SERVICES);
        swapRateService = container.get<ISwapRateService>(TYPES.SwapRateService);
    })

    afterEach(() => {
        if (savedApiKey === undefined) {
            delete process.env.HERMES_API_KEY;
        } else {
            process.env.HERMES_API_KEY = savedApiKey;
        }
    })

    it("Should send the API key as a bearer token", () => {
        process.env.HERMES_API_KEY = 'test-api-key';
        const hermesClient = (buildService() as any).priceServiceConnection;
        assert.deepEqual(hermesClient.headers, { Authorization: 'Bearer test-api-key' });
    })

    it("Should send no authorization header when the API key is unset", () => {
        delete process.env.HERMES_API_KEY;
        const hermesClient = (buildService() as any).priceServiceConnection;
        assert.deepEqual(hermesClient.headers, {});
    })

    it("Should report unhealthy when the price read is rejected", async () => {
        process.env.HERMES_API_KEY = 'test-api-key';
        const pricingService = buildService();
        (pricingService as any).priceServiceConnection.getLatestPriceUpdates = async () => {
            throw new Error('Unexpected status code: 401 unauthorized');
        };

        const healthResult = await pricingService.getHealth();

        assert.equal(healthResult.status, HealthStatus.UN_HEALTHY);
        assert.isFalse(healthResult.hermes_connected);
    })
})
