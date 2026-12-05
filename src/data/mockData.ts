import { Exercise, FacultyRecord, StudentRecord, Submission, Violation } from '../types';

const OPEN_WINDOW = '2026-01-01T00:00';
const CLOSE_WINDOW = '2027-12-31T23:59';

export const INITIAL_EXERCISES: Exercise[] = [
  {
    id: 'EX_1',
    title: 'Greatest Among Three Numbers',
    category: 'GUI Components & Event Handling',
    difficulty: 'Easy',
    assessmentType: 'LAB',
    openTime: OPEN_WINDOW,
    closeTime: CLOSE_WINDOW,
    aim: 'To develop an Android application to find greatest among three numbers using GUI Components.',
    algorithm: `Step 1: Start.
Step 2: Open a new Android Project from File Menu.
Step 3: Choose Empty Activity Window to design your Application.
Step 4: Design the application in Design Editor Window with required tools (t1, t2, t3 EditTexts, Find Button, res TextView).
Step 5: Open MainActivity.java file and type the code inside the class to find greatest among three numbers.
Step 6: Get three numbers from user using GUI Components.
Step 7: Run the Application.
Step 8: Stop.`,
    description:
      'Aim: To develop an Android application to find greatest among three numbers using GUI Components.\n\nDesign activity_main.xml with three numeric EditTexts (t1, t2, t3), a Button ("Find", onClick="compute"), and a TextView (res) to display the greatest integer.',
    publicInput: '124\n236\n572',
    publicOutput: '572',
    privateInput: '45\n99\n12',
    privateOutput: '99',
    starterCode: `// === FILE: activity_main.xml ===
<?xml version="1.0" encoding="utf-8"?>
<androidx.constraintlayout.widget.ConstraintLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    xmlns:tools="http://schemas.android.com/tools"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    tools:context="MainActivity">

    <TextView
        android:id="@+id/textView"
        android:layout_width="265dp"
        android:layout_height="42dp"
        android:text="Greatest among 3 nos"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        tools:layout_editor_absoluteY="48dp"
        tools:ignore="MissingConstraints" />

    <EditText
        android:id="@+id/t1"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="60dp"
        android:ems="10"
        android:inputType="number"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@+id/textView" />

    <EditText
        android:id="@+id/t2"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="56dp"
        android:ems="10"
        android:inputType="number"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintHorizontal_bias="0.497"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@+id/t1" />

    <EditText
        android:id="@+id/t3"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginStart="100dp"
        android:layout_marginTop="60dp"
        android:ems="10"
        android:inputType="number"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@+id/t2"
        tools:ignore="MissingConstraints" />

    <Button
        android:id="@+id/button"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="56dp"
        android:text="Find"
        android:onClick="compute"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintHorizontal_bias="0.498"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@+id/t3" />

    <TextView
        android:id="@+id/res"
        android:layout_width="173dp"
        android:layout_height="31dp"
        android:layout_marginTop="52dp"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@+id/button" />

</androidx.constraintlayout.widget.ConstraintLayout>

// === FILE: MainActivity.java ===
package com.example.greatestamong3nos;

import android.os.Bundle;
import android.view.View;
import android.widget.EditText;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import com.example.greatestamong3nos.R;

public class MainActivity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
    }

    int readNumber(int id) {
        return Integer.parseInt(((EditText) findViewById(id)).getText().toString());
    }

    public void compute(View view) {
        int num1 = readNumber(R.id.t1);
        int num2 = readNumber(R.id.t2);
        int num3 = readNumber(R.id.t3);
        int result;
        if (num1 > num2 && num1 > num3)
            result = num1;
        else if (num2 > num1 && num2 > num3)
            result = num2;
        else
            result = num3;
        ((TextView) findViewById(R.id.res)).setText(Integer.toString(result));
    }
}`,
  },
  {
    id: 'EX_2',
    title: 'Application Using Radio Button',
    category: 'RadioGroup & Toast',
    difficulty: 'Easy',
    assessmentType: 'LAB',
    openTime: OPEN_WINDOW,
    closeTime: CLOSE_WINDOW,
    aim: 'To develop an android application using radio button.',
    algorithm: `Step 1: Start.
Step 2: Open a new Android Project from File Menu.
Step 3: Choose Empty Activity Window to design your Application.
Step 4: Design the application in Design Editor Window with RadioGroup (r), RadioButtons (r2: BSC, r1: BCA) and Button (b1).
Step 5: Open MainActivity.java file and type the code inside the class to work with radio button.
Step 6: Get choice from user and display Toast notification.
Step 7: Run the Application.
Step 8: Stop.`,
    description:
      'Aim: To develop an android application using radio button.\n\nCreate a RadioGroup (r) containing RadioButtons for BSC (r2) and BCA (r1). Selecting a department and pressing the "enter" Button (b1) displays a Toast with the chosen department.',
    publicInput: 'BCA',
    publicOutput: 'Toast: BCA',
    privateInput: 'BSC',
    privateOutput: 'Toast: BSC',
    starterCode: `// === FILE: activity_main.xml ===
<?xml version="1.0" encoding="utf-8"?>
<androidx.constraintlayout.widget.ConstraintLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    xmlns:tools="http://schemas.android.com/tools"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    tools:context=".MainActivity">

    <TextView
        android:id="@+id/textView"
        android:layout_width="237dp"
        android:layout_height="75dp"
        android:text="Application Using Radio Button "
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        tools:ignore="MissingConstraints"
        tools:layout_editor_absoluteY="69dp" />

    <TextView
        android:id="@+id/textView2"
        android:layout_width="267dp"
        android:layout_height="89dp"
        android:layout_marginTop="76dp"
        android:text="Choose Your Department"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@+id/textView" />

    <RadioGroup
        android:id="@+id/r"
        android:layout_width="120dp"
        android:layout_height="94dp"
        android:layout_marginStart="8dp"
        android:layout_marginTop="40dp"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@+id/textView2">

        <RadioButton
            android:id="@+id/r2"
            android:layout_width="139dp"
            android:layout_height="wrap_content"
            android:text="BSC" />

        <RadioButton
            android:id="@+id/r1"
            android:layout_width="139dp"
            android:layout_height="wrap_content"
            android:text="BCA" />
    </RadioGroup>

    <Button
        android:id="@+id/b1"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="56dp"
        android:text="enter"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintHorizontal_bias="0.498"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@+id/r"
        tools:ignore="MissingConstraints" />

</androidx.constraintlayout.widget.ConstraintLayout>

// === FILE: MainActivity.java ===
package com.example.myapplicationradiobutton;

import androidx.appcompat.app.AppCompatActivity;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.RadioGroup;
import android.widget.Toast;

public class MainActivity extends AppCompatActivity {
    private Button b2;
    String ans1;
    String ans2;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        RadioGroup b1 = (RadioGroup) findViewById(R.id.r);
        Button add = (Button) findViewById(R.id.b1);

        b1.setOnCheckedChangeListener(new RadioGroup.OnCheckedChangeListener() {
            public void onCheckedChanged(RadioGroup group, int checkedId) {
                add.setOnClickListener(new View.OnClickListener() {
                    public void onClick(View v) {
                        switch (checkedId) {
                            case R.id.r1:
                                ans1 = "BCA";
                                Toast.makeText(getApplicationContext(), "BCA", Toast.LENGTH_LONG).show();
                                break;
                            case R.id.r2:
                                ans2 = "BSC";
                                Toast.makeText(getApplicationContext(), "BSC", Toast.LENGTH_LONG).show();
                                break;
                        }
                    }
                });
            }
        });
    }
}`,
  },
  {
    id: 'EX_3',
    title: 'Application Using Alert Dialog Box',
    category: 'AlertDialog & Back Press',
    difficulty: 'Easy',
    assessmentType: 'LAB',
    openTime: OPEN_WINDOW,
    closeTime: CLOSE_WINDOW,
    aim: 'To develop an android application using Alert Dialog Box.',
    algorithm: `Step 1: Start.
Step 2: Open a new Android Project from File Menu.
Step 3: Choose Empty Activity Window to design your Application.
Step 4: Design the application in Design Editor Window with USER NAME, PASSWORD fields and "Press the Back Button" prompt.
Step 5: Open MainActivity.java file and override onBackPressed() to build and show an AlertDialog Box.
Step 6: Press Back Button of android device to get Alert Dialog box ("Alert !", "Do you want to exit ?", Yes/No).
Step 7: Run the Application.
Step 8: Stop.`,
    description:
      'Aim: To develop an android application using Alert Dialog Box.\n\nDesign a login screen with USER NAME and PASSWORD fields. Override onBackPressed() in MainActivity.java to show an AlertDialog ("Alert !", "Do you want to exit ?") with Positive ("Yes" -> finish()) and Negative ("No" -> dialog.cancel()) actions.',
    publicInput: 'MOBAPPDEV\n123456\nBACK',
    publicOutput: 'AlertDialog: Alert ! | Do you want to exit ? [Yes/No]',
    privateInput: 'STUDENT\nPASS\nBACK',
    privateOutput: 'AlertDialog: Alert ! | Do you want to exit ? [Yes/No]',
    starterCode: `// === FILE: activity_main.xml ===
<?xml version="1.0" encoding="utf-8"?>
<androidx.constraintlayout.widget.ConstraintLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    xmlns:tools="http://schemas.android.com/tools"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    tools:context=".MainActivity">

    <TextView
        android:id="@+id/textView4"
        android:layout_width="278dp"
        android:layout_height="40dp"
        android:text="Application Using Alert Dialog Box"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        tools:layout_editor_absoluteY="46dp"
        tools:ignore="MissingConstraints" />

    <TextView
        android:id="@+id/textView2"
        android:layout_width="151dp"
        android:layout_height="42dp"
        android:layout_marginTop="132dp"
        android:text="USER NAME"
        app:layout_constraintTop_toBottomOf="@+id/textView4"
        tools:ignore="MissingConstraints"
        tools:layout_editor_absoluteX="29dp" />

    <TextView
        android:id="@+id/textView3"
        android:layout_width="149dp"
        android:layout_height="38dp"
        android:layout_marginTop="104dp"
        android:text="PASSWORD"
        app:layout_constraintTop_toBottomOf="@+id/textView2"
        tools:ignore="MissingConstraints"
        tools:layout_editor_absoluteX="29dp" />

    <EditText
        android:id="@+id/editTextTextPersonName"
        android:layout_width="145dp"
        android:layout_height="43dp"
        android:layout_marginStart="40dp"
        android:layout_marginTop="133dp"
        android:ems="10"
        android:inputType="textPersonName"
        android:text="Name"
        app:layout_constraintStart_toEndOf="@+id/textView2"
        app:layout_constraintTop_toBottomOf="@+id/textView4"
        tools:ignore="MissingConstraints" />

    <EditText
        android:id="@+id/editTextTextPassword"
        android:layout_width="143dp"
        android:layout_height="36dp"
        android:layout_marginStart="42dp"
        android:layout_marginTop="104dp"
        android:ems="10"
        android:inputType="textPassword"
        app:layout_constraintStart_toEndOf="@+id/textView3"
        app:layout_constraintTop_toBottomOf="@+id/editTextTextPersonName"
        tools:ignore="MissingConstraints" />

    <TextView
        android:id="@+id/textView5"
        android:layout_width="232dp"
        android:layout_height="41dp"
        android:text="Press the Back Button"
        app:layout_constraintBottom_toBottomOf="parent"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@+id/editTextTextPassword"
        app:layout_constraintVertical_bias="0.697" />

</androidx.constraintlayout.widget.ConstraintLayout>

// === FILE: MainActivity.java ===
package com.example.myapplicationalertdialogbox;

import android.content.DialogInterface;
import android.os.Bundle;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;

public class MainActivity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
    }

    @Override
    public void onBackPressed() {
        AlertDialog.Builder builder = new AlertDialog.Builder(MainActivity.this);
        builder.setMessage("Do you want to exit ?");
        builder.setTitle("Alert !");
        builder.setCancelable(false);
        builder.setPositiveButton("Yes", (DialogInterface.OnClickListener) (dialog, which) -> {
            finish();
        });
        builder.setNegativeButton("No", (DialogInterface.OnClickListener) (dialog, which) -> {
            dialog.cancel();
        });
        AlertDialog alertDialog = builder.create();
        alertDialog.show();
    }
}`,
  },
  {
    id: 'EX_4',
    title: 'Greatest Among Three Numbers (Single Activity)',
    category: 'Single Activity Logic',
    difficulty: 'Easy',
    assessmentType: 'LAB',
    openTime: OPEN_WINDOW,
    closeTime: CLOSE_WINDOW,
    aim: 'To develop an Android application to find greatest among three numbers using Single activity.',
    algorithm: `Step 1: Start.
Step 2: Open a new Android Project from File Menu.
Step 3: Choose Empty Activity Window to design your application.
Step 4: Design the application in Design Editor Window with etNum1, etNum2, etNum3, btnFind, and tvResult.
Step 5: Open MainActivity.java / MainActivity.kt file and write the click listener logic to default empty fields to "0" and find the greatest among three numbers.
Step 6: Get three numbers from user using Single activity.
Step 7: Run the Application.
Step 8: Stop.`,
    description:
      'Aim: To develop an Android application to find greatest among three numbers using Single activity.\n\nUse etNum1, etNum2, etNum3 EditTexts, btnFind ("Find Greatest") Button, and tvResult TextView. Empty EditTexts default to "0" before computing the largest integer.',
    publicInput: '82\n13\n78',
    publicOutput: '82',
    privateInput: '15\n42\n9',
    privateOutput: '42',
    starterCode: `// === FILE: activity_main.xml ===
<?xml version="1.0" encoding="utf-8"?>
<androidx.constraintlayout.widget.ConstraintLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    xmlns:tools="http://schemas.android.com/tools"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    tools:context=".MainActivity">

    <!-- First Number -->
    <EditText
        android:id="@+id/etNum1"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:hint="Enter first number"
        android:inputType="number"
        android:layout_margin="16dp"
        app:layout_constraintTop_toTopOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent" />

    <!-- Second Number -->
    <EditText
        android:id="@+id/etNum2"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:hint="Enter second number"
        android:inputType="number"
        android:layout_margin="16dp"
        app:layout_constraintTop_toBottomOf="@id/etNum1"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent" />

    <!-- Third Number -->
    <EditText
        android:id="@+id/etNum3"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:hint="Enter third number"
        android:inputType="number"
        android:layout_margin="16dp"
        app:layout_constraintTop_toBottomOf="@id/etNum2"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent" />

    <!-- Button -->
    <Button
        android:id="@+id/btnFind"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Find Greatest"
        android:layout_marginTop="24dp"
        app:layout_constraintTop_toBottomOf="@id/etNum3"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent" />

    <!-- Result TextView -->
    <TextView
        android:id="@+id/tvResult"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Result will appear here"
        android:textSize="18sp"
        android:textStyle="bold"
        android:layout_marginTop="24dp"
        app:layout_constraintTop_toBottomOf="@id/btnFind"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent" />

</androidx.constraintlayout.widget.ConstraintLayout>

// === FILE: MainActivity.java ===
package com.example.greatest;

import androidx.appcompat.app.AppCompatActivity;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;

public class MainActivity extends AppCompatActivity {
    private EditText meditTextText;
    private EditText meditTextText2;
    private EditText meditTextText3;
    private TextView mtextviewResult;
    private Button mbuttonAdd;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        meditTextText = findViewById(R.id.etNum1);
        meditTextText2 = findViewById(R.id.etNum2);
        meditTextText3 = findViewById(R.id.etNum3);
        mtextviewResult = findViewById(R.id.tvResult);
        mbuttonAdd = findViewById(R.id.btnFind);

        mbuttonAdd.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (meditTextText.getText().toString().length() == 0) {
                    meditTextText.setText("0");
                }
                if (meditTextText2.getText().toString().length() == 0) {
                    meditTextText2.setText("0");
                }
                if (meditTextText3.getText().toString().length() == 0) {
                    meditTextText3.setText("0");
                }
                int num1 = Integer.parseInt(meditTextText.getText().toString());
                int num2 = Integer.parseInt(meditTextText2.getText().toString());
                int num3 = Integer.parseInt(meditTextText3.getText().toString());
                int largest = num3 > (num1 > num2 ? num1 : num2) ? num3 : ((num1 > num2) ? num1 : num2);
                mtextviewResult.setText(String.valueOf(largest));
            }
        });
    }
}`,
  },
  {
    id: 'EX_5',
    title: 'Greatest Among Three Numbers (Multi Activity)',
    category: 'Multi-Activity & Intents',
    difficulty: 'Medium',
    assessmentType: 'LAB',
    openTime: OPEN_WINDOW,
    closeTime: CLOSE_WINDOW,
    aim: 'To develop an Android application to find greatest among three numbers using Multi activity.',
    algorithm: `Step 1: Start.
Step 2: Open a new Android Project from File Menu.
Step 3: Design activity_main.xml with LinearLayout containing etNum1, etNum2, etNum3, and btnFind.
Step 4: Design activity_second.xml (#E3F2FD background) with tvResult and btnBack ("Go Back").
Step 5: In MainActivity.kt, read the three numbers, pack VAL_1, VAL_2, VAL_3 into an Intent, and call startActivity(intent).
Step 6: In SecondActivity.kt, receive extras with getIntExtra(), compute maxOf(n1, n2, n3), display in tvResult, and call finish() on btnBack.
Step 7: Run the Application.
Step 8: Stop.`,
    description:
      'Aim: To develop an Android application to find greatest among three numbers using Multi activity.\n\nMainActivity collects 3 integers, sends VAL_1, VAL_2, VAL_3 via Intent extras to SecondActivity, which displays maxOf(n1, n2, n3) on a light-blue (#E3F2FD) screen with a "Go Back" button.',
    publicInput: '45\n56\n15',
    publicOutput: 'SecondActivity: 56',
    privateInput: '120\n85\n90',
    privateOutput: 'SecondActivity: 120',
    starterCode: `// === FILE: activity_main.xml ===
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools"
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:gravity="center"
    android:padding="24dp"
    tools:context=".MainActivity">

    <TextView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Greatest Number Finder"
        android:textSize="24sp"
        android:textStyle="bold"
        android:layout_marginBottom="32dp"/>

    <EditText
        android:id="@+id/etNum1"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Enter 1st Number"
        android:inputType="number"
        android:layout_marginBottom="16dp"/>

    <EditText
        android:id="@+id/etNum2"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Enter 2nd Number"
        android:inputType="number"
        android:layout_marginBottom="16dp"/>

    <EditText
        android:id="@+id/etNum3"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Enter 3rd Number"
        android:inputType="number"
        android:layout_marginBottom="24dp"/>

    <Button
        android:id="@+id/btnFind"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Find Greatest"
        android:paddingHorizontal="32dp"/>

</LinearLayout>

// === FILE: activity_second.xml ===
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:gravity="center"
    android:padding="24dp"
    android:background="#E3F2FD">

    <TextView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="The Result Is"
        android:textSize="20sp"
        android:layout_marginBottom="16dp"/>

    <TextView
        android:id="@+id/tvResult"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="0"
        android:textSize="48sp"
        android:textStyle="bold"
        android:textColor="@android:color/holo_blue_dark"
        android:layout_marginBottom="32dp"/>

    <Button
        android:id="@+id/btnBack"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Go Back"/>

</LinearLayout>

// === FILE: MainActivity.kt ===
package com.example.greatest_two_activity

import android.content.Intent
import android.os.Bundle
import android.widget.Button
import android.widget.EditText
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContentView(R.layout.activity_main)

        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.main)) { v, insets ->
            val systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(systemBars.left, systemBars.top, systemBars.right, systemBars.bottom)
            insets
        }

        // 1. Find Views
        val etNum1 = findViewById<EditText>(R.id.etNum1)
        val etNum2 = findViewById<EditText>(R.id.etNum2)
        val etNum3 = findViewById<EditText>(R.id.etNum3)
        val btnFind = findViewById<Button>(R.id.btnFind)

        // 2. Set Click Listener
        btnFind.setOnClickListener {
            val n1 = etNum1.text.toString().toIntOrNull() ?: 0
            val n2 = etNum2.text.toString().toIntOrNull() ?: 0
            val n3 = etNum3.text.toString().toIntOrNull() ?: 0

            // 3. Create Intent to start SecondActivity
            val intent = Intent(this, SecondActivity::class.java)

            // 4. Put the numbers into the Intent
            intent.putExtra("VAL_1", n1)
            intent.putExtra("VAL_2", n2)
            intent.putExtra("VAL_3", n3)

            // 5. Launch
            startActivity(intent)
        }
    }
}

// === FILE: SecondActivity.kt ===
package com.example.greatest_two_activity

import android.os.Bundle
import android.widget.Button
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

class SecondActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_second)

        // 1. Find Views
        val tvResult = findViewById<TextView>(R.id.tvResult)
        val btnBack = findViewById<Button>(R.id.btnBack)

        // 2. Receive Data from Intent
        val n1 = intent.getIntExtra("VAL_1", 0)
        val n2 = intent.getIntExtra("VAL_2", 0)
        val n3 = intent.getIntExtra("VAL_3", 0)

        // 3. Logic: Find the Greatest Number
        val largest = maxOf(n1, n2, n3)

        // 4. Display Result
        tvResult.text = largest.toString()

        // 5. Handle Back Button
        btnBack.setOnClickListener {
            finish()
        }
    }
}`,
  },
  {
    id: 'EX_6',
    title: 'Greatest Among Three Numbers (Fragments)',
    category: 'Fragments & Bundle',
    difficulty: 'Medium',
    assessmentType: 'LAB',
    openTime: OPEN_WINDOW,
    closeTime: CLOSE_WINDOW,
    aim: 'To develop an Android application to find greatest among three numbers using Fragments.',
    algorithm: `Step 1: Start.
Step 2: Open a new Android Project and configure AndroidManifest.xml and fragment container in activity_main.xml.
Step 3: Create fragment_input.xml with et_num1, et_num2, et_num3, and btn_calc, plus fragment_result.xml with tv_result.
Step 4: In MainActivity.kt, load InputFragment into R.id.fragment_container using supportFragmentManager.beginTransaction().
Step 5: In InputFragment.kt, validate non-empty inputs (else Toast "Please enter all numbers"), compute greatest, attach KEY_RESULT in Bundle, and replace fragment with addToBackStack(null).
Step 6: In ResultFragment.kt, extract KEY_RESULT from arguments Bundle and display "The Greatest Number is: $ans".
Step 7: Run the Application.
Step 8: Stop.`,
    description:
      'Aim: To develop an Android application to find greatest among three numbers using Fragments.\n\nMainActivity hosts InputFragment inside fragment_container. InputFragment validates all three inputs, passes KEY_RESULT via Bundle to ResultFragment with addToBackStack(null), and renders "The Greatest Number is: <ans>".',
    publicInput: '45\n85\n73',
    publicOutput: 'The Greatest Number is: 85',
    privateInput: '12\n34\n29',
    privateOutput: 'The Greatest Number is: 34',
    starterCode: `// === FILE: AndroidManifest.xml ===
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">
    <application
        android:allowBackup="true"
        android:dataExtractionRules="@xml/data_extraction_rules"
        android:fullBackupContent="@xml/backup_rules"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/Theme.Greatestfragments">
        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>

// === FILE: fragment_input.xml ===
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:gravity="center"
    android:padding="20dp">

    <EditText
        android:id="@+id/et_num1"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="First Number"
        android:inputType="number"/>

    <EditText
        android:id="@+id/et_num2"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Second Number"
        android:inputType="number"/>

    <EditText
        android:id="@+id/et_num3"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Third Number"
        android:inputType="number"/>

    <Button
        android:id="@+id/btn_calc"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Find Greatest"
        android:layout_marginTop="20dp"/>
</LinearLayout>

// === FILE: fragment_result.xml ===
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:gravity="center"
    android:padding="20dp">

    <TextView
        android:id="@+id/tv_result"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="The Greatest Number is: 0"
        android:textSize="20sp"
        android:textStyle="bold" />
</LinearLayout>

// === FILE: MainActivity.kt ===
package com.example.greatest_fragments

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        if (savedInstanceState == null) {
            supportFragmentManager.beginTransaction()
                .setReorderingAllowed(true)
                .add(R.id.fragment_container, InputFragment())
                .commit()
        }
    }
}

// === FILE: InputFragment.kt ===
package com.example.greatest_fragments

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.Toast
import androidx.fragment.app.Fragment

class InputFragment : Fragment() {
    override fun onCreateView(
        inflater: LayoutInflater, container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View? {
        val view = inflater.inflate(R.layout.fragment_input, container, false)
        val etNum1 = view.findViewById<EditText>(R.id.et_num1)
        val etNum2 = view.findViewById<EditText>(R.id.et_num2)
        val etNum3 = view.findViewById<EditText>(R.id.et_num3)
        val btnCalc = view.findViewById<Button>(R.id.btn_calc)

        btnCalc.setOnClickListener {
            val t1 = etNum1.text.toString()
            val t2 = etNum2.text.toString()
            val t3 = etNum3.text.toString()

            if (t1.isNotEmpty() && t2.isNotEmpty() && t3.isNotEmpty()) {
                val n1 = t1.toInt()
                val n2 = t2.toInt()
                val n3 = t3.toInt()
                val greatest = maxOf(n1, n2, n3)

                val bundle = Bundle()
                bundle.putInt("KEY_RESULT", greatest)

                val resultFragment = ResultFragment()
                resultFragment.arguments = bundle

                parentFragmentManager.beginTransaction()
                    .replace(R.id.fragment_container, resultFragment)
                    .addToBackStack(null)
                    .commit()
            } else {
                Toast.makeText(context, "Please enter all numbers", Toast.LENGTH_SHORT).show()
            }
        }
        return view
    }
}

// === FILE: ResultFragment.kt ===
package com.example.greatest_fragments

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.fragment.app.Fragment

class ResultFragment : Fragment() {
    override fun onCreateView(
        inflater: LayoutInflater, container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View? {
        val view = inflater.inflate(R.layout.fragment_result, container, false)
        val tvResult = view.findViewById<TextView>(R.id.tv_result)

        // 1. Get the Arguments (The Bundle)
        val args = arguments
        if (args != null) {
            // 2. Extract the number using the same KEY
            val ans = args.getInt("KEY_RESULT", 0)
            tvResult.text = "The Greatest Number is: $ans"
        }
        return view
    }
}`,
  },
  {
    id: 'EX_7',
    title: 'Greatest Among Three Numbers (Landscape Orientation)',
    category: 'Responsive Layout (layout-land)',
    difficulty: 'Medium',
    assessmentType: 'LAB',
    openTime: OPEN_WINDOW,
    closeTime: CLOSE_WINDOW,
    aim: 'To develop an Android application to find greatest among three numbers in the landscape orientation.',
    algorithm: `Step 1: Start.
Step 2: Open your project in Android Studio and go to App -> res -> layout folder.
Step 3: Right-click on layout and select New -> Layout Resource File named activity_main.
Step 4: In Available Qualifiers, select Orientation and choose Landscape (Directory changes to layout-land).
Step 5: Open activity_main(land).xml and add a vertical Guideline at 0.5 (centerGuideline), placing etNum1..3 on the left 50% and btnFind + tvResult on the right 50%.
Step 6: Open MainActivity.java to connect views with findViewById() and compute the greatest number.
Step 7: Run the Application in Landscape Orientation.
Step 8: Stop.`,
    description:
      'Aim: To develop an Android application to find greatest among three numbers in the landscape orientation.\n\nProvide both portrait activity_main.xml and landscape layout-land/activity_main(Land).xml using a 50% vertical Guideline (centerGuideline) splitting input fields left and action/result right.',
    publicInput: '165\n256\n452',
    publicOutput: 'Greatest: 452',
    privateInput: '910\n340\n720',
    privateOutput: 'Greatest: 910',
    starterCode: `// === FILE: activity_main.xml ===
<?xml version="1.0" encoding="utf-8"?>
<androidx.constraintlayout.widget.ConstraintLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    xmlns:tools="http://schemas.android.com/tools"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    tools:context=".MainActivity">

    <EditText
        android:id="@+id/etNum1"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:hint="Enter first number"
        android:inputType="number"
        android:layout_margin="16dp"
        app:layout_constraintTop_toTopOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent" />

    <EditText
        android:id="@+id/etNum2"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:hint="Enter second number"
        android:inputType="number"
        android:layout_margin="16dp"
        app:layout_constraintTop_toBottomOf="@id/etNum1"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent" />

    <EditText
        android:id="@+id/etNum3"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:hint="Enter third number"
        android:inputType="number"
        android:layout_margin="16dp"
        app:layout_constraintTop_toBottomOf="@id/etNum2"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent" />

    <Button
        android:id="@+id/btnFind"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Find Greatest"
        android:layout_marginTop="24dp"
        app:layout_constraintTop_toBottomOf="@id/etNum3"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent" />

    <TextView
        android:id="@+id/tvResult"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Result will appear here"
        android:textSize="18sp"
        android:textStyle="bold"
        android:layout_marginTop="24dp"
        app:layout_constraintTop_toBottomOf="@id/btnFind"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent" />

</androidx.constraintlayout.widget.ConstraintLayout>

// === FILE: activity_main(land).xml ===
<?xml version="1.0" encoding="utf-8"?>
<androidx.constraintlayout.widget.ConstraintLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    xmlns:tools="http://schemas.android.com/tools"
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    tools:context=".MainActivity">

    <androidx.constraintlayout.widget.Guideline
        android:id="@+id/centerGuideline"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:orientation="vertical"
        app:layout_constraintGuide_percent="0.5" />

    <EditText
        android:id="@+id/etNum1"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:hint="Enter first number"
        android:inputType="number"
        android:layout_margin="8dp"
        app:layout_constraintTop_toTopOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toStartOf="@id/centerGuideline" />

    <EditText
        android:id="@+id/etNum2"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:hint="Enter second number"
        android:inputType="number"
        android:layout_margin="8dp"
        app:layout_constraintTop_toBottomOf="@id/etNum1"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toStartOf="@id/centerGuideline" />

    <EditText
        android:id="@+id/etNum3"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:hint="Enter third number"
        android:inputType="number"
        android:layout_margin="8dp"
        app:layout_constraintTop_toBottomOf="@id/etNum2"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toStartOf="@id/centerGuideline" />

    <Button
        android:id="@+id/btnFind"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:text="Find Greatest"
        android:layout_margin="16dp"
        app:layout_constraintTop_toTopOf="parent"
        app:layout_constraintStart_toEndOf="@id/centerGuideline"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintBottom_toTopOf="@+id/tvResult"
        app:layout_constraintVertical_chainStyle="packed" />

    <TextView
        android:id="@+id/tvResult"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Result will appear here"
        android:textSize="24sp"
        android:textStyle="bold"
        android:layout_marginTop="16dp"
        app:layout_constraintTop_toBottomOf="@id/btnFind"
        app:layout_constraintStart_toEndOf="@id/centerGuideline"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintBottom_toBottomOf="parent" />

</androidx.constraintlayout.widget.ConstraintLayout>

// === FILE: MainActivity.java ===
package com.example.greatest;

import androidx.appcompat.app.AppCompatActivity;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;

public class MainActivity extends AppCompatActivity {
    private EditText meditTextText;
    private EditText meditTextText2;
    private EditText meditTextText3;
    private TextView mtextviewResult;
    private Button mbuttonAdd;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        meditTextText = findViewById(R.id.etNum1);
        meditTextText2 = findViewById(R.id.etNum2);
        meditTextText3 = findViewById(R.id.etNum3);
        mtextviewResult = findViewById(R.id.tvResult);
        mbuttonAdd = findViewById(R.id.btnFind);

        mbuttonAdd.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (meditTextText.getText().toString().length() == 0) {
                    meditTextText.setText("0");
                }
                if (meditTextText2.getText().toString().length() == 0) {
                    meditTextText2.setText("0");
                }
                if (meditTextText3.getText().toString().length() == 0) {
                    meditTextText3.setText("0");
                }
                int num1 = Integer.parseInt(meditTextText.getText().toString());
                int num2 = Integer.parseInt(meditTextText2.getText().toString());
                int num3 = Integer.parseInt(meditTextText3.getText().toString());
                int largest = num3 > (num1 > num2 ? num1 : num2) ? num3 : ((num1 > num2) ? num1 : num2);
                mtextviewResult.setText("Greatest: " + largest);
            }
        });
    }
}`,
  },
  {
    id: 'EX_8',
    title: 'Personal Details Application',
    category: 'Toolbar Menu, DatePicker & Photo Picker',
    difficulty: 'Hard',
    assessmentType: 'LAB',
    openTime: OPEN_WINDOW,
    closeTime: CLOSE_WINDOW,
    aim: 'To develop an application to display personal details using GUI Components.',
    algorithm: `Step 1: Start.
Step 2: Open a new Android Project from File Menu and create Main_Menu.xml with menu_input ("Input Details") and menu_display ("Display Details").
Step 3: Design activity_main.xml with MaterialToolbar (my_toolbar), ScrollView (layoutInput), and LinearLayout (layoutDisplay).
Step 4: Include Full Name (etName), Gender RadioGroup (rgGender: rbMale, rbFemale), Date of Birth DatePickerDialog (btnPickDateTime), and Photo Picker (btnUploadPhoto).
Step 5: Open MainActivity.kt and override onCreateOptionsMenu() and onOptionsItemSelected() to toggle input/display views and call saveData() & updateDisplayUI().
Step 6: Get personal details from user and view them via Display Details menu option.
Step 7: Run the application.
Step 8: Stop.`,
    description:
      'Aim: To develop an application to display personal details using GUI Components.\n\nIncludes MaterialToolbar options menu (Input Details / Display Details), Name EditText, Gender RadioGroup, DatePickerDialog for DOB, ActivityResultContracts.GetContent photo upload, and formatted summary display.',
    publicInput: 'Tharun\nMale\n4/3/2007',
    publicOutput: 'Name: Tharun\nGender: Male\nDOB: 4/3/2007',
    privateInput: 'Ananya\nFemale\n12/8/2006',
    privateOutput: 'Name: Ananya\nGender: Female\nDOB: 12/8/2006',
    starterCode: `// === FILE: Main_Menu.xml ===
<?xml version="1.0" encoding="utf-8"?>
<menu xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto">
    <item
        android:id="@+id/menu_input"
        android:title="Input Details"
        app:showAsAction="never" />
    <item
        android:id="@+id/menu_display"
        android:title="Display Details"
        app:showAsAction="never" />
</menu>

// === FILE: activity_main.xml ===
<?xml version="1.0" encoding="utf-8"?>
<androidx.constraintlayout.widget.ConstraintLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:layout_width="match_parent"
    android:layout_height="match_parent">

    <com.google.android.material.appbar.MaterialToolbar
        android:id="@+id/my_toolbar"
        android:layout_width="match_parent"
        android:layout_height="?attr/actionBarSize"
        android:background="?attr/colorPrimary"
        app:titleTextColor="@android:color/white"
        app:popupTheme="@style/ThemeOverlay.AppCompat.Light"
        app:layout_constraintTop_toTopOf="parent" />

    <ScrollView
        android:id="@+id/layoutInput"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:padding="16dp"
        android:visibility="visible"
        app:layout_constraintTop_toBottomOf="@id/my_toolbar"
        app:layout_constraintBottom_toBottomOf="parent">

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:orientation="vertical">

            <TextView
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="Personal Details Input"
                android:textSize="20sp"
                android:textStyle="bold"
                android:layout_marginBottom="16dp"/>

            <EditText
                android:id="@+id/etName"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:hint="Enter Full Name"
                android:inputType="textPersonName" />

            <TextView
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="Select Gender:"
                android:layout_marginTop="16dp"/>

            <RadioGroup
                android:id="@+id/rgGender"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:orientation="horizontal">
                <RadioButton
                    android:id="@+id/rbMale"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:text="Male"/>
                <RadioButton
                    android:id="@+id/rbFemale"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:text="Female"/>
            </RadioGroup>

            <Button
                android:id="@+id/btnPickDateTime"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="16dp"
                android:text="Select Date of Birth"
                style="@style/Widget.MaterialComponents.Button.OutlinedButton"/>

            <TextView
                android:id="@+id/tvSelectedDateTime"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="No Date/Time Selected"
                android:layout_gravity="center"
                android:padding="8dp"/>

            <Button
                android:id="@+id/btnUploadPhoto"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:text="Upload Photo"
                android:layout_marginTop="16dp"/>

            <ImageView
                android:id="@+id/imgPreview"
                android:layout_width="150dp"
                android:layout_height="150dp"
                android:layout_gravity="center"
                android:layout_marginTop="10dp"
                android:scaleType="centerCrop"
                android:src="@android:drawable/ic_menu_gallery"
                android:background="#EEEEEE"/>
        </LinearLayout>
    </ScrollView>

    <LinearLayout
        android:id="@+id/layoutDisplay"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:padding="16dp"
        android:orientation="vertical"
        android:gravity="center_horizontal"
        android:visibility="gone"
        app:layout_constraintTop_toBottomOf="@id/my_toolbar"
        app:layout_constraintBottom_toBottomOf="parent">

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="Submitted Details"
            android:textSize="22sp"
            android:textStyle="bold"
            android:layout_marginBottom="20dp"/>

        <ImageView
            android:id="@+id/imgDisplay"
            android:layout_width="200dp"
            android:layout_height="200dp"
            android:layout_marginBottom="20dp"
            android:background="#DDDDDD"/>

        <TextView
            android:id="@+id/tvDisplayName"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:textSize="18sp"
            android:text="Name: ---"/>

        <TextView
            android:id="@+id/tvDisplayGender"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:textSize="18sp"
            android:text="Gender: ---"/>

        <TextView
            android:id="@+id/tvDisplayDOB"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:textSize="18sp"
            android:text="DOB: ---"/>
    </LinearLayout>
</androidx.constraintlayout.widget.ConstraintLayout>

// === FILE: MainActivity.kt ===
package com.example.personaldetails

import android.app.DatePickerDialog
import android.net.Uri
import android.os.Bundle
import android.view.Menu
import android.view.MenuItem
import android.view.View
import android.widget.*
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import java.util.*

class MainActivity : AppCompatActivity() {
    // Data Storage Variables
    private var savedName = ""
    private var savedGender = ""
    private var savedDOB = ""
    private var savedPhotoUri: Uri? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        // 1. Setup Toolbar FIRST
        val toolbar = findViewById<androidx.appcompat.widget.Toolbar>(R.id.my_toolbar)
        setSupportActionBar(toolbar)
        supportActionBar?.title = "Personal Details"

        // 2. Initialize other views AFTER
        val btnPickDateTime = findViewById<Button>(R.id.btnPickDateTime)
        val btnUploadPhoto = findViewById<Button>(R.id.btnUploadPhoto)
        val imgPreview = findViewById<ImageView>(R.id.imgPreview)
        val tvSelectedDateTime = findViewById<TextView>(R.id.tvSelectedDateTime)

        // 1. Photo Picker Logic
        val pickMedia = registerForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
            if (uri != null) {
                savedPhotoUri = uri
                imgPreview.setImageURI(uri)
            }
        }

        btnUploadPhoto.setOnClickListener {
            pickMedia.launch("image/*")
        }

        // 2. Date Picker Logic
        btnPickDateTime.setOnClickListener {
            val c = Calendar.getInstance()
            DatePickerDialog(this, { _, year, month, day ->
                savedDOB = "$day/\${month + 1}/$year"
                tvSelectedDateTime.text = savedDOB
            }, c.get(Calendar.YEAR), c.get(Calendar.MONTH), c.get(Calendar.DAY_OF_MONTH)).show()
        }
    }

    // 3. Setup Menu
    override fun onCreateOptionsMenu(menu: Menu?): Boolean {
        menuInflater.inflate(R.menu.main_menu, menu)
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        val inputLayout = findViewById<ScrollView>(R.id.layoutInput)
        val displayLayout = findViewById<LinearLayout>(R.id.layoutDisplay)

        return when (item.itemId) {
            R.id.menu_input -> {
                inputLayout.visibility = View.VISIBLE
                displayLayout.visibility = View.GONE
                true
            }
            R.id.menu_display -> {
                saveData()
                updateDisplayUI()
                inputLayout.visibility = View.GONE
                displayLayout.visibility = View.VISIBLE
                true
            }
            else -> super.onOptionsItemSelected(item)
        }
    }

    // Helper Function: Grab data from UI elements
    private fun saveData() {
        val etName = findViewById<EditText>(R.id.etName)
        val rgGender = findViewById<RadioGroup>(R.id.rgGender)
        savedName = etName.text.toString()

        val selectedId = rgGender.checkedRadioButtonId
        if (selectedId != -1) {
            val radioButton = findViewById<RadioButton>(selectedId)
            savedGender = radioButton.text.toString()
        }
    }

    // Helper Function: Show data in the output section
    private fun updateDisplayUI() {
        findViewById<TextView>(R.id.tvDisplayName).text = "Name: $savedName"
        findViewById<TextView>(R.id.tvDisplayGender).text = "Gender: $savedGender"
        findViewById<TextView>(R.id.tvDisplayDOB).text = "DOB: $savedDOB"
        if (savedPhotoUri != null) {
            findViewById<ImageView>(R.id.imgDisplay).setImageURI(savedPhotoUri)
        }
    }
}`,
  },
];

export const INITIAL_STUDENTS: StudentRecord[] = [
  {
    email: 'tharun.bca@student.hindustanuniv.ac.in',
    regNo: '2411001',
    name: 'Tharun',
    department: 'Department of Computer Applications (BCA Cybersecurity)',
    section: 'A',
    batch: 'A',
    submissionsCount: 0,
    violationsCount: 0,
  },
];

export const INITIAL_FACULTY: FacultyRecord[] = [
  {
    email: 'faculty@hindustanuniv.ac.in',
    name: 'Dr. Sathish Kumar M',
    department: 'Department of Computer Applications',
    section: 'ALL',
    batch: 'ALL',
  },
];

export const INITIAL_SUBMISSIONS: Submission[] = [];
export const INITIAL_VIOLATIONS: Violation[] = [];
