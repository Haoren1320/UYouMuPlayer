package app.uaoan.umovie

import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.TextView
import com.journeyapps.barcodescanner.DecoratedBarcodeView

/**
 * Portrait QR / barcode camera screen backed by ZXing Android Embedded (pure Java, no .so).
 * Returns Intents.Scan extras via RESULT_OK for MainActivity.qrScanLauncher.
 */
class QrCaptureActivity : com.journeyapps.barcodescanner.CaptureActivity() {

    private lateinit var barcodeView: DecoratedBarcodeView
    private var torchOn = false

    override fun initializeContent(): DecoratedBarcodeView {
        setContentView(R.layout.um_qr_capture)
        barcodeView = findViewById(R.id.zxing_barcode_scanner)
        return barcodeView
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prompt = intent.getStringExtra("PROMPT_MESSAGE").orEmpty()
            .ifBlank { "对准二维码或条形码，自动识别" }
        findViewById<TextView>(R.id.um_qr_hint)?.text = prompt
        barcodeView.statusView.visibility = View.GONE

        findViewById<View>(R.id.um_qr_close)?.setOnClickListener { finish() }
        findViewById<Button>(R.id.um_qr_torch)?.setOnClickListener { btn ->
            torchOn = !torchOn
            try {
                if (torchOn) barcodeView.setTorchOn() else barcodeView.setTorchOff()
                (btn as Button).text = if (torchOn) "手电筒：开" else "手电筒：关"
            } catch (_: Throwable) {
                (btn as Button).text = "闪光灯不可用"
            }
        }
    }
}