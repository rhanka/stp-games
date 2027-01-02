package ca.senttech.games;

import android.content.Context;
import android.os.Bundle;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesResponseListener;
import com.google.androidbrowserhelper.playbilling.digitalgoods.ConnectedBillingWrapper;
import com.google.androidbrowserhelper.playbilling.digitalgoods.DigitalGoodsCallback;
import com.google.androidbrowserhelper.playbilling.digitalgoods.DigitalGoodsRequestHandler;
import com.google.androidbrowserhelper.playbilling.digitalgoods.ListPurchasesCall;
import com.google.androidbrowserhelper.playbilling.provider.BillingWrapperFactory;
import com.google.androidbrowserhelper.trusted.DelegationService;

import java.util.Collections;
import java.util.List;

/** Exposes the one non-consumable through the browser helper's verified TWA delegation. */
public final class FlipperBillingService extends DelegationService {
    private static final String SKU = "flipper_all_tables";
    private static final int OK = BillingClient.BillingResponseCode.OK;

    @Override
    public void onCreate() {
        super.onCreate();
        registerExtraCommandHandler(new FlipperGoods(getApplicationContext()));
    }

    private static final class FlipperGoods extends DigitalGoodsRequestHandler {
        private final ConnectedBillingWrapper billing;

        FlipperGoods(Context context) {
            super(context);
            billing = new ConnectedBillingWrapper(BillingWrapperFactory.get(context, (result, token) -> {})) {
                @Override
                public void queryPurchases(String type, PurchasesResponseListener callback) {
                    if (!BillingClient.ProductType.INAPP.equals(type)) {
                        callback.onQueryPurchasesResponse(BillingResult.newBuilder().setResponseCode(OK).build(),
                                Collections.emptyList());
                        return;
                    }
                    super.queryPurchases(type, (result, purchases) -> reportOwned(result, purchases, callback));
                }
            };
        }

        @Override
        public boolean handle(String command, Bundle args, DigitalGoodsCallback callback) {
            if (ListPurchasesCall.COMMAND_NAME.equals(command)) {
                ListPurchasesCall call = ListPurchasesCall.create(callback);
                if (call == null) return false;
                call.call(billing);
                return true;
            }
            // The unlock can never be consumed or restored from purchase history.
            return "getDetails".equals(command) && super.handle(command, args, callback);
        }

        private void reportOwned(BillingResult result, List<Purchase> purchases, PurchasesResponseListener callback) {
            if (result.getResponseCode() == OK) {
                for (Purchase purchase : purchases) {
                    if (!purchase.getProducts().contains(SKU)) continue;
                    if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                        // Pending is neither a completed purchase nor a conclusive empty result.
                        callback.onQueryPurchasesResponse(BillingResult.newBuilder()
                                .setResponseCode(BillingClient.BillingResponseCode.ERROR).build(),
                                Collections.emptyList());
                        return;
                    }
                    if (purchase.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                    if (purchase.isAcknowledged()) {
                        callback.onQueryPurchasesResponse(result, Collections.singletonList(purchase));
                    } else {
                        billing.acknowledge(purchase.getPurchaseToken(), acknowledged ->
                            callback.onQueryPurchasesResponse(acknowledged, acknowledged.getResponseCode() == OK
                                    ? Collections.singletonList(purchase) : Collections.emptyList()));
                    }
                    return;
                }
            }
            callback.onQueryPurchasesResponse(result, Collections.emptyList());
        }
    }
}
